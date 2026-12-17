const auth=require('../lib/auth');
module.exports=async(req,res)=>{try{
 if(req.method!=='POST')return auth.json(res,405,{error:'Method not allowed'});
 await auth.endSession(req,res);
 return auth.json(res,200,{ok:true});
}catch(e){console.error(e);return auth.json(res,500,{error:'Logout failed.'});}};
