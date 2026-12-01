import {Fragment,type ReactNode} from "react";

// Small, intentionally restricted Markdown renderer for private sermon manuscripts.
// Content is always rendered as React text nodes, never injected as HTML.
function inline(text:string):ReactNode[]{
 const result:ReactNode[]=[];
 const pattern=/(\*\*([^*\n]+)\*\*|__([^_\n]+)__|\*([^*\n]+)\*|_([^_\n]+)_|`([^`\n]+)`)/g;
 let last=0,match:RegExpExecArray|null;
 while((match=pattern.exec(text))!==null){
  if(match.index>last)result.push(text.slice(last,match.index));
  const part=match[2]||match[3]||match[4]||match[5]||match[6]||"";
  const key=match.index;
  if(match[2]||match[3])result.push(<strong key={key}>{part}</strong>);
  else if(match[4]||match[5])result.push(<em key={key}>{part}</em>);
  else result.push(<code key={key}>{part}</code>);
  last=pattern.lastIndex;
 }
 if(last<text.length)result.push(text.slice(last));
 return result.length?result:[text];
}
const isBlock=(line:string)=>/^\s{0,3}(#{1,6}\s|[-*+]\s|\d+[.)]\s|>\s?|([-*_]\s*){3,}$)/.test(line);
export function SermonFormattedText({content}:{content:string}){
 const lines=content.replace(/\r\n?/g,"\n").split("\n");
 const blocks:ReactNode[]=[];
 let i=0;
 while(i<lines.length){
  const line=lines[i],trimmed=line.trim();
  if(!trimmed){i++;continue;}
  const h=/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
  if(h){const level=h[1].length;const body=inline(h[2]);blocks.push(level===1?<h1 key={i}>{body}</h1>:level===2?<h2 key={i}>{body}</h2>:level===3?<h3 key={i}>{body}</h3>:<h4 key={i}>{body}</h4>);i++;continue;}
  if(/^\s{0,3}([-*_]\s*){3,}$/.test(line)){blocks.push(<hr key={i}/>);i++;continue;}
  const quote=/^\s{0,3}>\s?(.*)$/.exec(line);
  if(quote){const start=i,items:string[]=[];while(i<lines.length){const q=/^\s{0,3}>\s?(.*)$/.exec(lines[i]);if(!q)break;items.push(q[1]);i++;}blocks.push(<blockquote key={start}>{inline(items.join(" "))}</blockquote>);continue;}
  const list=/^\s{0,3}([-*+]|\d+[.)])\s+(.+)$/.exec(line);
  if(list){const start=i,ordered=/^\d/.test(list[1]),items:ReactNode[]=[];while(i<lines.length){const item=/^\s{0,3}([-*+]|\d+[.)])\s+(.+)$/.exec(lines[i]);if(!item||/^\d/.test(item[1])!==ordered)break;items.push(<li key={i}>{inline(item[2])}</li>);i++;}blocks.push(ordered?<ol key={start}>{items}</ol>:<ul key={start}>{items}</ul>);continue;}
  const start=i,paragraph:string[]=[];
  while(i<lines.length&&lines[i].trim()&&(i===start||!isBlock(lines[i]))){paragraph.push(lines[i].trim());i++;}
  if(i===start){blocks.push(<p key={start}>{inline(trimmed)}</p>);i++;continue;}
  blocks.push(<p key={start}>{paragraph.map((part,index)=><Fragment key={index}>{index>0?" ":null}{inline(part)}</Fragment>)}</p>);
 }
 return <div className="sermon-formatted-text">{blocks.length?blocks:<p className="sermon-empty-manuscript">Write a manuscript to preview it here.</p>}</div>;
}
