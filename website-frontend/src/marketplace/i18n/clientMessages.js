import vi from './client-vi.json' with {type:'json'};
import en from './client-en.json' with {type:'json'};
// API errors are produced after browser events; read the current route on each call.
export function clientMessage(key,locale=globalThis.location?.pathname?.split('/')[1]??'vi'){
 return (locale==='en'?en:vi)[key]??key;
}
