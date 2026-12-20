// Conservative GOLDX entry policy. Broker holiday hours can differ.
export function entryWindow(now:number){
  const date=new Date(now), day=date.getUTCDay(), hour=date.getUTCHours();
  const weekend=day===0||day===6||(day===5&&hour>=21);
  const paused=weekend||hour>=21||hour<1;
  const next=new Date(now);
  if(weekend)next.setUTCDate(date.getUTCDate()+(day===0?1:8-day));
  else if(hour>=21)next.setUTCDate(date.getUTCDate()+1);
  next.setUTCHours(paused?1:21,0,0,0);
  return {paused,label:weekend?'Weekend pause':paused?'Rollover pause':'Entry window',next:next.getTime()};
}
