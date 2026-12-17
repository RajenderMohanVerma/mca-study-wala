const db=require('../lib/db');const auth=require('../lib/auth');
module.exports=async(req,res)=>{try{
 const user=await auth.currentUser(req);
 if(!user)return auth.json(res,401,{error:'Please log in first.'});
 if(req.method!=='POST')return auth.json(res,405,{error:'Method not allowed'});
 const b=await auth.readBody(req);
 if(b.name!==undefined){
  const name=String(b.name||'').trim();
  if(name.length<2)return auth.json(res,400,{error:'Please enter your full name.'});
  const updated=await db.updateUserName(user.id,name.slice(0,60));
  return auth.json(res,200,{user:auth.publicUser(updated)});
 }
 if(b.newPassword!==undefined){
  const current=String(b.currentPassword||''), next=String(b.newPassword||'');
  if(next.length<6)return auth.json(res,400,{error:'New password must be at least 6 characters.'});
  const full=await db.findUserById(user.id);
  if(!full||!auth.verifyPassword(current,full.password_hash))
    return auth.json(res,401,{error:'Current password is incorrect.'});
  await db.updateUserPassword(user.id,auth.hashPassword(next));
  return auth.json(res,200,{ok:true,message:'Password changed.'});
 }
 return auth.json(res,400,{error:'Nothing to update.'});
}catch(e){console.error(e);return auth.json(res,500,{error:'Could not update profile.'});}};
