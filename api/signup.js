const db=require('../lib/db');const auth=require('../lib/auth');
module.exports=async(req,res)=>{try{
 if(req.method!=='POST')return auth.json(res,405,{error:'Method not allowed'});
 const b=await auth.readBody(req);
 const name=String(b.name||'').trim();
 const identifier=String(b.identifier||b.email||b.phone||'').trim();
 const password=String(b.password||'');
 if(name.length<2)return auth.json(res,400,{error:'Please enter your full name.'});
 if(password.length<6)return auth.json(res,400,{error:'Password must be at least 6 characters.'});
 let email=null,phone=null;
 if(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier))email=identifier.toLowerCase();
 else if(/^[+0-9][0-9\s-]{7,14}$/.test(identifier))phone=identifier.replace(/[\s-]/g,'');
 else return auth.json(res,400,{error:'Enter a valid Gmail/email address or phone number.'});
 if(await db.identifierExists(email,phone))return auth.json(res,409,{error:'An account with this email/phone already exists. Please log in.'});
 const username=await auth.generateUsername(name);
 const user=await db.createUser({name,username,email,phone,passwordHash:auth.hashPassword(password)});
 await auth.startSession(res,user.id);
 return auth.json(res,201,{user:auth.publicUser(user),username,message:'Account created. Save your username for login.'});
}catch(e){console.error(e);return auth.json(res,500,{error:'Signup failed. Please try again.'});}};
