const db=require('../lib/db');const auth=require('../lib/auth');
module.exports=async(req,res)=>{try{
 const user=await auth.currentUser(req);
 if(!user)return auth.json(res,401,{error:'Please log in first.'});
 if(req.method==='GET')return auth.json(res,200,{attempts:await db.listAttempts(user.id)});
 if(req.method==='POST'){
  const b=await auth.readBody(req);
  const total=Number(b.total),correct=Number(b.correct),wrong=Number(b.wrong),skipped=Number(b.skipped);
  if(!b.subjectCode||!(total>0))return auth.json(res,400,{error:'Invalid attempt data.'});
  const score=correct; // 1 mark per question, no negative marking
  const accuracy=total?Math.round((correct/total)*1000)/10:0;
  const saved=await db.saveAttempt(user.id,{subjectCode:String(b.subjectCode),total,correct,wrong,skipped,score,accuracy,unitStats:b.unitStats||{},questionIds:Array.isArray(b.questionIds)?b.questionIds.slice(0,100):[]});
  return auth.json(res,201,{attempt:{...saved,score,accuracy}});
 }
 return auth.json(res,405,{error:'Method not allowed'});
}catch(e){console.error(e);return auth.json(res,500,{error:'Could not save/load attempts.'});}};
