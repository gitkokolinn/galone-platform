import {chatTextParts} from '../../../shared/chatLinks.js';
export default function ChatText({text}:{text:string}){return chatTextParts(text).map((part,i)=>part.href?<a key={i} href={part.href} target="_blank" rel="noopener noreferrer">{part.text}</a>:part.text)}
