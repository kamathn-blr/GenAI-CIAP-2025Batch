import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const userSchema = new Schema({
  email:{type:String,required:true,unique:true,lowercase:true,trim:true}, name:{type:String,required:true,trim:true}, role:{type:String,enum:['student','faculty','admin','hod'],required:true},
  department:{type:Schema.Types.ObjectId,ref:'Department'}, passwordHash:{type:String,select:false}, active:{type:Boolean,default:false}, mustResetPassword:{type:Boolean,default:true},authVersion:{type:Number,default:0}
},{timestamps:true});
const departmentSchema = new Schema({name:{type:String,required:true,trim:true},code:{type:String,required:true,unique:true,uppercase:true}},{timestamps:true});
const courseSchema = new Schema({
  code: { type: String, required: true, uppercase: true },
  name: { type: String, required: true },
  department: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
  faculty: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  semester: { type: String, required: true }
}, { timestamps: true });
courseSchema.index({code:1,semester:1},{unique:true});
const enrollmentSchema = new Schema({student:{type:Schema.Types.ObjectId,ref:'User',required:true},course:{type:Schema.Types.ObjectId,ref:'Course',required:true}},{timestamps:true});
enrollmentSchema.index({student:1,course:1},{unique:true});
const surveySchema = new Schema({title:{type:String,required:true},course:{type:Schema.Types.ObjectId,ref:'Course',required:true},opensAt:{type:Date,required:true},closesAt:{type:Date,required:true},estimatedMinutes:{type:Number,min:1,max:120,default:4},status:{type:String,enum:['draft','open','closed'],default:'draft'},questions:[{text:{type:String,required:true},type:{type:String,enum:['rating','multiple_choice','yes_no','open_text'],required:true},options:[String]}]},{timestamps:true});
const responseSchema = new Schema({survey:{type:Schema.Types.ObjectId,ref:'Survey',required:true,index:true},answers:[{questionId:{type:Schema.Types.ObjectId,required:true},value:Schema.Types.Mixed}],sentiment:{type:String,enum:['Positive','Neutral','Negative']},topics:[String]},{strict:true,versionKey:false});
const trackerSchema = new Schema({student:{type:Schema.Types.ObjectId,ref:'User',required:true},survey:{type:Schema.Types.ObjectId,ref:'Survey',required:true},submittedAt:{type:Date,default:Date.now}},{timestamps:true});
trackerSchema.index({student:1,survey:1},{unique:true});
const tokenSchema = new Schema({user:{type:Schema.Types.ObjectId,ref:'User',required:true,index:true},tokenHash:{type:String,required:true,unique:true},purpose:{type:String,enum:['activation','password_reset'],required:true},expiresAt:{type:Date,required:true,expires:0}},{timestamps:true});
const auditSchema = new Schema({actor:{type:Schema.Types.ObjectId,ref:'User'},action:{type:String,required:true},entity:{type:String,required:true},entityId:String,metadata:Schema.Types.Mixed,ip:String},{timestamps:true});
export const User=model('User',userSchema); export const Department=model('Department',departmentSchema); export const Course=model('Course',courseSchema); export const Enrollment=model('Enrollment',enrollmentSchema); export const Survey=model('Survey',surveySchema); export const Response=model('Response',responseSchema); export const SubmissionTracker=model('SubmissionTracker',trackerSchema); export const AuthToken=model('AuthToken',tokenSchema); export const AuditLog=model('AuditLog',auditSchema);
