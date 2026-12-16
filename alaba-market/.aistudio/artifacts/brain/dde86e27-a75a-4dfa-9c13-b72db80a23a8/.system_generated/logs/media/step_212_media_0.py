
import os
from dotenv import load_dotenv
import time
import hmac
import asyncio
import logging
import threading

from datetime import datetime, timezone
from contextlib import asynccontextmanager

import MetaTrader5 as mt5

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Header, HTTPException


# =====================================================
# ZACKSBOT MT5 BRIDGE PRO 2.0
# CONTINUOUS LIVE DATA | READ ONLY
# =====================================================

load_dotenv()

TOKEN = os.getenv("MT5_BRIDGE_TOKEN", "")

STREAM_INTERVAL = float(os.getenv("STREAM_INTERVAL", "1.0"))
MAX_TICK_AGE = float(os.getenv("MAX_TICK_AGE", "15"))

MT5_LOCK = threading.RLock()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | ZACKSBOT | %(levelname)s | %(message)s"
)

logger = logging.getLogger("ZACKSBOT")


# =====================================================
# MT5 CONNECTION MANAGEMENT
# =====================================================

def ensure_mt5_connection():

    with MT5_LOCK:

        terminal = mt5.terminal_info()

        if terminal is not None:
            return True, "MT5 connected successfully"

        if not mt5.initialize():
            error = str(mt5.last_error())
            logger.error("MT5 connection failed: %s", error)
            return False, error

        logger.info("MT5 connection established")

        return True, "MT5 connected successfully"


def find_gold_symbol():

    global GOLD_SYMBOL

    with MT5_LOCK:

        if GOLD_SYMBOL:

            info = mt5.symbol_info(GOLD_SYMBOL)

            if info is not None:
                mt5.symbol_select(GOLD_SYMBOL, True)
                return GOLD_SYMBOL

        symbols = mt5.symbols_get()

        if symbols is None:
            return None

        candidates = [
            s.name for s in symbols
            if "XAUUSD" in s.name.upper()
        ]

        if not candidates:
            return None

        # Prefer the broker's standard XAUUSD symbol.
        candidates.sort(
            key=lambda name: (
                0 if name.upper() == "XAUUSD" else
                1 if name.upper() == "XAUUSDM" else 2,
                len(name)
            )
        )

        for name in candidates:

            if mt5.symbol_select(name, True):

                GOLD_SYMBOL = name

                logger.info("Gold symbol selected: %s", name)

                return name

        return None


GOLD_SYMBOL = None


# =====================================================
# LIVE MARKET DATA
# =====================================================

def get_market_snapshot():

    with MT5_LOCK:

        connected, message = ensure_mt5_connection()

        if not connected:
            return {
                "status": "disconnected",
                "error": message
            }

        account = mt5.account_info()

        if account is None:
            return {
                "status": "disconnected",
                "error": "MT5 account information unavailable"
            }

        symbol = find_gold_symbol()

        if symbol is None:
            return {
                "status": "error",
                "error": "XAUUSD symbol unavailable"
            }

        tick = mt5.symbol_info_tick(symbol)

        if tick is None:
            return {
                "status": "error",
                "error": "Gold market quote unavailable"
            }

        if tick.bid <= 0 or tick.ask <= 0:
            return {
                "status": "error",
                "error": "Invalid gold market quote"
            }

        tick_timestamp = (
            tick.time_msc / 1000
            if tick.time_msc
            else tick.time
        )

        age = max(0, time.time() - tick_timestamp)

        market_status = (
            "connected"
            if age <= MAX_TICK_AGE
            else "stale"
        )

        return {
            "service": "ZACKSBOT MT5 BRIDGE PRO",
            "status": market_status,
            "mode": "READ_ONLY",
            "symbol": symbol,
            "bid": tick.bid,
            "ask": tick.ask,
            "spread": round(tick.ask - tick.bid, 5),
            "digits": mt5.symbol_info(symbol).digits,
            "tick_age_seconds": round(age, 2),
            "tick_timestamp_utc": datetime.fromtimestamp(
                tick_timestamp,
                timezone.utc
            ).isoformat(),
            "server_timestamp_utc": datetime.now(
                timezone.utc
            ).isoformat(),
            "account_connected": True
        }


# =====================================================
# APPLICATION LIFECYCLE
# =====================================================

@asynccontextmanager
async def lifespan(app: FastAPI):

    logger.info("ZACKSBOT BRIDGE PRO starting")

    if not TOKEN or len(TOKEN) < 32:
        logger.error("Bridge token missing or too short")
    else:
        logger.info("Security token configuration verified")

    yield

    with MT5_LOCK:
        mt5.shutdown()

    logger.info("ZACKSBOT BRIDGE PRO stopped")


app = FastAPI(
    title="ZACKSBOT MT5 BRIDGE PRO 2.0",
    description="Secure continuous read-only XAUUSD market data",
    version="2.0.0",
    lifespan=lifespan
)


# =====================================================
# HTTP ENDPOINTS
# =====================================================

@app.get("/")
def home():

    return {
        "service": "ZACKSBOT MT5 BRIDGE PRO",
        "version": "2.0.0",
        "status": "running",
        "mode": "READ_ONLY",
        "streaming": True
    }


@app.get("/health")
def health():

    return {
        "service": "ZACKSBOT MT5 BRIDGE PRO",
        "version": "2.0.0",
        "server_status": "running",
        "token_configured": bool(TOKEN),
        "mode": "READ_ONLY",
        "stream_interval_seconds": STREAM_INTERVAL
    }


@app.get("/market/snapshot")
def market_snapshot(token: str = Header(..., alias="X-Bridge-Token")):

    if not TOKEN or len(TOKEN) < 32:
        raise HTTPException(
            status_code=503,
            detail="Bridge security token is not configured"
        )

    if not hmac.compare_digest(token, TOKEN):
        raise HTTPException(
            status_code=401,
            detail="Unauthorized"
        )

    return get_market_snapshot()

# =====================================================
# AUTHENTICATED WEBSOCKET
# =====================================================

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):

    await websocket.accept()

    if not TOKEN or len(TOKEN) < 32:

        await websocket.send_json({
            "error": "Bridge security configuration unavailable"
        })

        await websocket.close(code=1011)
        return

    authenticated = False

    try:

        # Authentication must happen within 10 seconds.
        try:

            auth = await asyncio.wait_for(
                websocket.receive_json(),
                timeout=10
            )

        except asyncio.TimeoutError:

            await websocket.close(code=1008)
            return
        if not isinstance(auth, dict):
            await websocket.send_json({
                "error": "Invalid authentication message"
            })
            await websocket.close(code=1008)
            return

        supplied_token = str(auth.get("token", ""))

        if (
            auth.get("type") != "auth"
            or not hmac.compare_digest(supplied_token, TOKEN)
            ):
            await websocket.send_json({
                "error": "Authentication failed"
            })

            await websocket.close(code=1008)
            return

        authenticated = True

        connected, message = await asyncio.to_thread(
            ensure_mt5_connection
        )

        if not connected:

            await websocket.send_json({
                "error": message
            })

            await websocket.close(code=1011)
            return

        logger.info("Authenticated WebSocket client connected")

        await websocket.send_json({
            "type": "authenticated",
            "status": "authenticated",
            "message": message,
            "mode": "READ_ONLY",
            "available_actions": [
                "snapshot",
                "subscribe",
                "unsubscribe",
                "ping"
            ]
        })

        streaming = False

        while True:

            try:

                request = await asyncio.wait_for(
                    websocket.receive_json(),
                    timeout=STREAM_INTERVAL if streaming else 30
                )

                if not isinstance(request, dict):

                    await websocket.send_json({
                        "type": "error",
                        "message": "Invalid request format"
                    })

                    continue

                action = request.get("action")

                if action == "snapshot":

                    data = await asyncio.to_thread(
                        get_market_snapshot
                    )

                    await websocket.send_json({
                        "type": "market_data",
                        "data": data
                    })

                elif action == "subscribe":

                    streaming = True

                    data = await asyncio.to_thread(
                        get_market_snapshot
                    )

                    await websocket.send_json({
                        "type": "subscription",
                        "status": "active",
                        "data": data
                    })

                elif action == "unsubscribe":

                    streaming = False

                    await websocket.send_json({
                        "type": "subscription",
                        "status": "stopped"
                    })

                elif action == "ping":

                    await websocket.send_json({
                        "type": "pong",
                        "timestamp_utc": datetime.now(
                            timezone.utc
                        ).isoformat()
                    })

                else:

                    await websocket.send_json({
                        "type": "error",
                        "message": "Unsupported action. READ_ONLY mode enforced."
                    })

            except asyncio.TimeoutError:

                if streaming:

                    data = await asyncio.to_thread(
                        get_market_snapshot
                    )

                    await websocket.send_json({
                        "type": "market_data",
                        "data": data
                    })

    except WebSocketDisconnect:

        logger.info("WebSocket client disconnected")

    except Exception:

        logger.exception("WebSocket processing error")

        try:
            await websocket.close(code=1011)
        except Exception:
            pass

    finally:

        if authenticated:
            logger.info("Authenticated session ended")
