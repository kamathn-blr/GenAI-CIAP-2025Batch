import { User, Course, Enrollment, Survey, Response, SubmissionTracker } from '../models/index.js';
import { analyzeSentiment } from './sentiment.js';
import { summarizeFeedback } from './aiSummary.js';

// Only questions explicitly configured as 1–5 ratings contribute to averages.
// Numeric-looking text or multiple-choice answers must never be treated as ratings.
export function ratingValues(survey, responses) {
  const ratingQuestionIds = new Set(
    survey.questions.filter(question => question.type === 'rating').map(question => String(question._id))
  );
  return responses.flatMap(response => response.answers
    .filter(answer => ratingQuestionIds.has(String(answer.questionId)))
    .map(answer => Number(answer.value))
    .filter(value => Number.isFinite(value) && value >= 1 && value <= 5));
}

export async function studentSurveys(user){
  const enrollments=await Enrollment.find({student:user._id}).select('course').lean();
  const courseIds=enrollments.map(e=>e.course);const now=new Date();
  const surveys=await Survey.find({course:{$in:courseIds},status:'open',opensAt:{$lte:now},closesAt:{$gte:now}}).populate({path:'course',select:'code name faculty',populate:{path:'faculty',select:'name'}}).lean();
  const trackerRows=await SubmissionTracker.find({student:user._id}).select('survey').lean();
  const doneSet=new Set(trackerRows.map(x=>String(x.survey)));
  const completed=await SubmissionTracker.find({student:user._id}).populate({path:'survey',populate:{path:'course',select:'code name faculty',populate:{path:'faculty',select:'name'}}}).lean();
  return{role:'student',pending:surveys.filter(s=>!doneSet.has(String(s._id))).map(s=>({id:s._id,title:s.title,deadline:s.closesAt,estimatedMinutes:s.estimatedMinutes,course:{code:s.course.code,name:s.course.name,faculty:s.course.faculty?.name||'Faculty'},questions:s.questions})),completed:completed.filter(x=>x.survey).map(x=>({id:String(x.survey._id),title:x.survey.title,course:{code:x.survey.course?.code,name:x.survey.course?.name,faculty:x.survey.course?.faculty?.name||'Faculty'},submitted:true}))};
}

export async function overview(user){
  if(user.role==='student')return studentSurveys(user);
  if(user.role==='hod'&&!user.department)throw Object.assign(new Error('HOD account must be assigned to a department.'),{status:403});
  const filter=user.role==='faculty'?{faculty:user._id}:user.role==='hod'?{department:user.department}:{};
  const courses=await Course.find(filter).populate('department','name').populate('faculty','name');
  const surveys=await Survey.find({course:{$in:courses.map(c=>c._id)}}).populate('course','code name').sort({closesAt:-1});
  const result=[];
  for(const survey of surveys){const course=courses.find(c=>c._id.equals(survey.course._id));const enrolled=await Enrollment.countDocuments({course:course._id});const responseCount=await SubmissionTracker.countDocuments({survey:survey._id});const responses=await Response.find({survey:survey._id});const ratings=ratingValues(survey,responses);result.push({survey:{id:survey.id,title:survey.title,status:survey.status,closesAt:survey.closesAt},course:{id:course.id,code:course.code,name:course.name,faculty:course.faculty?.name,department:course.department?.name},responseCount,enrolled,responseRate:enrolled?Math.round(responseCount/enrolled*100):0,averageRating:ratings.length?+(ratings.reduce((a,b)=>a+b,0)/ratings.length).toFixed(2):null,commentsVisible:responseCount>=5});}
  return{role:user.role,courses:result,lowRatingAlerts:result.filter(x=>x.averageRating!==null&&x.averageRating<3),metrics:{courseCount:courses.length,responseCount:result.reduce((n,x)=>n+x.responseCount,0)}};
}

export async function facultyAnalytics(user){
  if(user.role==='hod'&&!user.department)throw Object.assign(new Error('HOD account must be assigned to a department.'),{status:403});
  const filter=user.role==='faculty'?{faculty:user._id}:user.role==='hod'?{department:user.department}:{};
  const courses=await Course.find(filter);const out=[];
  for(const course of courses){
    const surveys=await Survey.find({course:course._id}).sort({closesAt:-1});const enrolled=await Enrollment.countDocuments({course:course._id});
    for(const survey of surveys){
      const responseCount=await SubmissionTracker.countDocuments({survey:survey._id});const responses=await Response.find({survey:survey._id});
      const ratings=ratingValues(survey,responses);const commentsVisible=responseCount>=5;
      const openQuestions=survey.questions.filter(q=>q.type==='open_text');
      const comments=commentsVisible?responses.flatMap(r=>r.answers.filter(a=>openQuestions.some(q=>String(q._id)===String(a.questionId))).map(a=>({text:String(a.value),sentiment:analyzeSentiment(String(a.value)).sentiment,topics:r.topics||[]}))):[];
      const competencies={Clarity:/clear|explain/i,CourseMaterial:/material|resource|content/i,Engagement:/engag|participat/i,Punctuality:/punct|timely/i,Grading:/grad|feedback|assess/i};
      const competency=Object.fromEntries(Object.entries(competencies).map(([name,pattern])=>{if(responseCount<5)return[name,null];const question=survey.questions.find(q=>q.type==='rating'&&pattern.test(q.text));const values=question?responses.map(r=>r.answers.find(a=>String(a.questionId)===String(question._id))?.value).map(Number).filter(n=>n>=1&&n<=5):[];return[name,values.length?+(values.reduce((a,b)=>a+b,0)/values.length).toFixed(2):null]}));
      const sentiment=responseCount>=5?responses.reduce((a,r)=>(a[r.sentiment||'Neutral']++,a),{Positive:0,Neutral:0,Negative:0}):null;
      out.push({surveyId:String(survey._id),survey:survey.title,status:survey.status,opensAt:survey.opensAt,closedAt:survey.closesAt,course:course.code,semester:course.semester,enrolled,responseCount,responseRate:enrolled?Math.round(responseCount/enrolled*100):0,averageRating:ratings.length?+(ratings.reduce((a,b)=>a+b,0)/ratings.length).toFixed(2):null,competency,sentiment,commentsVisible,comments,summary:await summarizeFeedback(comments.map(x=>x.text))});
    }
  }
  return{courses:out};
}

export async function aggregateAnalytics(user){
  if(user.role==='hod'&&!user.department)return[];
  const filter=user.role==='faculty'?{faculty:user._id}:user.role==='hod'?{department:user.department}:{};const courses=await Course.find(filter);const out=[];
  for(const course of courses){const surveys=await Survey.find({course:course._id});const enrolled=await Enrollment.countDocuments({course:course._id});for(const survey of surveys){const responseCount=await SubmissionTracker.countDocuments({survey:survey._id});const responses=await Response.find({survey:survey._id});const values=ratingValues(survey,responses);out.push({course:course.code,survey:survey.title,responseCount,responseRate:enrolled?Math.round(responseCount/enrolled*100):0,averageRating:values.length?+(values.reduce((a,b)=>a+b,0)/values.length).toFixed(2):null});}}
  return out;
}
