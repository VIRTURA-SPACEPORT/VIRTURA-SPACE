import {handleReceipt} from './receipt.ts';
Deno.serve((req:Request)=>handleReceipt(req,k=>Deno.env.get(k),fetch));
