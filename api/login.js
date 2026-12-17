const db=require('../lib/db');const auth=require('../lib/auth');
module.exports=async(req,res)=>{try{
 if(req.method!=='POST')return auth.json(res,405,{error:'Method not allowed'});
 const b=await auth.readBody(req);
 const login=String(b.login||b.username||'').trim();
 const password=String(b.password||'');
 if(!login||!password)return auth.json(res,400,{error:'Enter username/email/phone and password.'});
 const user=await db.findUserByLogin(login);
 if(!user||!auth.verifyPassword(password,user.password_hash))return auth.json(res,401,{error:'Invalid login details.'});
 await auth.startSession(res,user.id);
 return auth.json(res,200,{user:auth.publicUser(user)});
}catch(e){console.error(e);return auth.json(res,500,{error:'Login failed. Please try again.'});}};
