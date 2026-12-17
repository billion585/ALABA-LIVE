import React,{useEffect,useState} from 'react';
import type {InAppPushNotification} from '../types/trading';
import {subscribeToPushNotifications,readAlertHistory} from '../services/alertService';

export function AlertHistory(){
 const [items,setItems]=useState<InAppPushNotification[]>(readAlertHistory);
 const [query,search]=useState('');
 useEffect(()=>subscribeToPushNotifications(()=>setItems(readAlertHistory())),[]);
 const matches=items.filter(x=>(x.title+' '+x.body+' '+x.id).toLowerCase().includes(query.toLowerCase()));
 return <details className="rounded-xl border border-teal-900 bg-slate-950 p-3">
 <summary className="cursor-pointer text-teal-300">Alert history ({items.length})</summary>
 <p className="py-2">This browser · Latest 500 events · Only paper entries represent simulated fills.</p>
 <input aria-label="Search alerts" className="p-2 w-full rounded bg-slate-800" placeholder="Search setup ID, engine or target" value={query} onChange={e=>search(e.target.value)}/>
 <div className="max-h-72 overflow-auto">{matches.map(x=><article key={x.id} className="border-b border-slate-800 py-3 break-words">
 <time>{new Date(x.timestamp).toLocaleString()}</time> · {x.osDelivered?'Desktop requested':'In app'}<p className="text-amber-200">{x.title}</p>{x.body}
 </article>)}</div></details>
}
