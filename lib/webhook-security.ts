import {lookup} from "node:dns/promises";
import {isIP} from "node:net";

function isUnsafeIpv4(address:string){
 const [first,second,third]=address.split(".").map(Number);
 return first===0||first===10||first===127||first>=224||
  (first===100&&second>=64&&second<=127)||
  (first===169&&second===254)||
  (first===172&&second>=16&&second<=31)||
  (first===192&&(second===0||second===168))||
  (first===198&&(second===18||second===19||second===51))||
  (first===203&&second===0&&third===113);
}

function mappedIpv4(address:string){
 const value=address.toLowerCase();
 if(!value.startsWith("::ffff:"))return null;
 const suffix=value.slice(7);
 if(suffix.includes("."))return suffix;
 const groups=suffix.split(":");
 if(groups.length!==2)return null;
 const high=Number.parseInt(groups[0],16),low=Number.parseInt(groups[1],16);
 if(!Number.isFinite(high)||!Number.isFinite(low))return null;
 return `${high>>8}.${high&255}.${low>>8}.${low&255}`;
}

export function isPublicAddress(address:string){
 const family=isIP(address);
 if(family===4)return !isUnsafeIpv4(address);
 if(family!==6)return false;
 const mapped=mappedIpv4(address);
 if(mapped)return !isUnsafeIpv4(mapped);
 const value=address.toLowerCase();
 return (value.startsWith("2")||value.startsWith("3"))&&
  !value.startsWith("2001:db8:")&&
  !value.startsWith("2001:0:")&&
  !value.startsWith("2001:2:")&&
  !value.startsWith("2001:10:");
}

export async function resolvePublicAddresses(hostname:string){
 const family=isIP(hostname);
 const addresses=family?[{address:hostname,family}]:await lookup(hostname,{all:true,verbatim:true});
 if(!addresses.length||addresses.some(({address})=>!isPublicAddress(address))){
  throw new Error("Callback host must resolve only to public IP addresses.");
 }
 return addresses;
}