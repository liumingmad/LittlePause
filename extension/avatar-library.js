import {validateAvatar} from './companion-settings.js';

// Content identities survive worker restarts, repeated saves and changes to the display name.
export async function mergeAvatarLibrary(existing,avatars=[]) {
  const entries=new Map();
  const candidates=[...(Array.isArray(existing)?existing.map(entry=>entry?.avatar):[]),...avatars];
  for(const candidate of candidates){
    if(!candidate)continue;
    let avatar;try{avatar=validateAvatar(candidate);}catch{continue;}
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(avatar.dataUrl));
    const id=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
    entries.set(id,{id,avatar});
  }
  return [...entries.values()];
}
