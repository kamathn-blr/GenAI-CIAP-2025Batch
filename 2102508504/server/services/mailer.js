import nodemailer from 'nodemailer';
let transport;
export async function sendAccountLink({to,name,token,purpose}){
  if(!process.env.SMTP_HOST){if(process.env.NODE_ENV==='production')throw new Error('SMTP_HOST is required to send account links');return {previewUrl:`${process.env.APP_ORIGIN||'http://localhost:3000'}/#${purpose}?token=${encodeURIComponent(token)}`};}
  transport ||= nodemailer.createTransport({host:process.env.SMTP_HOST,port:Number(process.env.SMTP_PORT||587),secure:process.env.SMTP_SECURE==='true',auth:process.env.SMTP_USER?{user:process.env.SMTP_USER,pass:process.env.SMTP_PASSWORD}:undefined});
  const label=purpose==='activation'?'Activate your Intellipaat School of Technology account':'Reset your CampusVoice password';
  const url=`${process.env.APP_ORIGIN}/#${purpose}?token=${encodeURIComponent(token)}`;
  await transport.sendMail({from:process.env.MAIL_FROM,to,subject:label,text:`Hello ${name},\n\n${label}: ${url}\n\nThis link expires in 60 minutes.`});
  return {};
}
