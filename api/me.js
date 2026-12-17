const auth=require('../lib/auth');
module.exports=async(req,res)=>{try{
 const user=await auth.currentUser(req);
 return auth.json(res,200,{user:auth.publicUser(user)});
}catch(e){console.error(e);return auth.json(res,500,{error:'Could not load session.'});}};
