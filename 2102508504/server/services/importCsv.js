export function parseCsv(text){
  if(typeof text!=='string'||text.length>2_000_000)throw new Error('CSV import is too large or invalid.');
  const rows=[];let row=[],cell='',quoted=false;
  for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'&&text[i+1]==='"'){cell+='"';i++;}else if(c==='"')quoted=false;else cell+=c;}else if(c==='"')quoted=true;else if(c===','){row.push(cell.trim());cell='';}else if(c==='\n'){row.push(cell.trim());if(row.some(Boolean))rows.push(row);row=[];cell='';}else if(c!=='\r')cell+=c;}
  if(quoted)throw new Error('CSV has an unclosed quoted field.');row.push(cell.trim());if(row.some(Boolean))rows.push(row);if(!rows.length)return[];
  const headers=rows.shift().map(x=>x.replace(/^\uFEFF/,'').toLowerCase().replaceAll(' ','_'));
  if(rows.length>5000)throw new Error('CSV imports are limited to 5,000 rows.');
  return rows.map(values=>Object.fromEntries(headers.map((h,i)=>[h,values[i]??''])));
}
