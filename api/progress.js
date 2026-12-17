const db=require('../lib/db');const auth=require('../lib/auth');
module.exports=async(req,res)=>{try{
 const user=await auth.currentUser(req);
 if(!user)return auth.json(res,401,{error:'Please log in first.'});
 if(req.method==='GET')return auth.json(res,200,{progress:await db.listProgress(user.id)});
 if(req.method==='POST'){
  const b=await auth.readBody(req);
  if(!b.itemKey||!b.kind)return auth.json(res,400,{error:'itemKey and kind are required.'});
  if(b.remove)await db.deleteProgress(user.id,String(b.itemKey));
  else await db.saveProgress(user.id,String(b.itemKey),String(b.kind),b.value??true);
  return auth.json(res,200,{ok:true});
 }
 return auth.json(res,405,{error:'Method not allowed'});
}catch(e){console.error(e);return auth.json(res,500,{error:'Could not save/load progress.'});}};
