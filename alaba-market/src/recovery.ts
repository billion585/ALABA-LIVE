let exposed=false;
export function protectSession(active:boolean){exposed=active}
export function recoverModule(message:string){
  if(exposed||!navigator.onLine||!/dynamically imported module|module script|preload css|loading chunk/i.test(message))return;
  try{
    const key='gold.asset.retry',now=Date.now();
    if(now-Number(sessionStorage.getItem(key))<120000)return;
    sessionStorage.setItem(key,String(now));
    location.reload();
  }catch{}
}
window.addEventListener('vite:preloadError',event=>{
  const error=(event as Event & {payload?:Error}).payload;
  recoverModule(error?.message??'');
});
