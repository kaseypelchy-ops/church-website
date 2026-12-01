/** Preview Tithely data without writing the ledger. Mapping must be reviewed before import. */
export type CsvPreview={columns:string[];records:Record<string,string>[];errors:string[];rowCount:number};
export function parseCsv(csv:string,maxRows=2000):CsvPreview{
 const records:string[][]=[];let current:string[]=[];let field="";let quoted=false;
 for(let i=0;i<csv.length;i++){
  const c=csv[i];
  if(quoted){if(c==='"'&&csv[i+1]==='"'){field+='"';i++;}else if(c==='"')quoted=false;else field+=c;}
  else if(c==='"'){if(field.length)throw Error("Unexpected quotation mark.");quoted=true;}
  else if(c===","){current.push(field);field="";}
  else if(c==="\n"||c==="\r"){if(c==="\r"&&csv[i+1]==="\n")i++;current.push(field);field="";if(current.some(Boolean))records.push(current);current=[];}
  else field+=c;
  if(records.length>maxRows+1)throw Error("CSV contains too many rows for preview.");
 }
 if(quoted)throw Error("Unclosed quoted field.");
 current.push(field);if(current.some(Boolean))records.push(current);
 const columns=(records.shift()??[]).map(v=>v.trim().replace(/^\uFEFF/,""));
 if(!columns.length||columns.length>70||columns.some(c=>!c)||new Set(columns.map(x=>x.toLowerCase())).size!==columns.length)throw Error("CSV must have unique, nonempty headers.");
 const errors:string[]=[];
 const mapped=records.map((row,i)=>{
  if(row.length!==columns.length)errors.push("Row "+(i+2)+" has "+row.length+" cells; expected "+columns.length+".");
  return Object.fromEntries(columns.map((name,j)=>[name,row[j]??""]));
 });
 return {columns,records:mapped.slice(0,25),errors:errors.slice(0,30),rowCount:records.length};
}
