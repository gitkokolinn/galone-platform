import {chatTextParts} from '../../shared/chatLinks';
export default function ChatText({text}){return chatTextParts(text).map((part,i)=>part.href?<a key={i} href={part.href} target="_blank" rel="noopener noreferrer">{part.text}</a>:part.text)}
