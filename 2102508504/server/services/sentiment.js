const terms = {
  positive: ['clear','helpful','engaging','excellent','supportive','organized','great','understand','interactive','patient','enjoyed','improved'],
  negative: ['confusing','unclear','slow','difficult','disorganized','boring','late','unfair','hard','improve','lacking','rushed']
};

export function analyzeSentiment(text = '') {
  const words = text.toLowerCase().match(/[a-z']+/g) || [];
  const score = words.reduce((n, word) => n + (terms.positive.includes(word) ? 1 : 0) - (terms.negative.includes(word) ? 1 : 0), 0);
  return { sentiment: score > 0 ? 'Positive' : score < 0 ? 'Negative' : 'Neutral', score };
}

export function summarizeComments(comments = []) {
  if (!comments.length) return { strengths: ['More responses are needed to identify strengths.'], improvements: ['More responses are needed to identify opportunities.'] };
  const positive=comments.filter(c=>analyzeSentiment(c).sentiment==='Positive');const negative=comments.filter(c=>analyzeSentiment(c).sentiment==='Negative');
  const themes=[['Clarity',/clear|explain|understand/i],['Course materials',/material|resource|example|reading/i],['Engagement',/engag|participat|interactive/i],['Pacing',/pace|fast|slow|time/i],['Grading and feedback',/grad|feedback|assess/i],['Organization',/organiz|structure|schedule/i]];
  const top=(subset)=>themes.map(([name,regex])=>({name,count:subset.filter(c=>regex.test(c)).length})).filter(x=>x.count>0).sort((a,b)=>b.count-a.count).slice(0,3).map(x=>`${x.name} (${x.count} comments)`);
  const strengthThemes=top(positive),improveThemes=top(negative);
  return {strengths:strengthThemes.length?strengthThemes:['Students have not raised a recurring strength theme yet.'],improvements:improveThemes.length?improveThemes:['Students have not raised a recurring improvement theme yet.']};
}
