import {createClient} from "@supabase/supabase-js";
const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const configured=Boolean(url&&key);
export const browserDb=configured?createClient(url!,key!):null;
export function serverDb(token?:string){if(!url||!key)throw new Error("Database not configured");return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:token?{Authorization:"Bearer "+token}:{}}});}
