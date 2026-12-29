export type Point={id:string;category:string;label:string;status:"confirmed"|"unclear"|"missing";text:string;quote:string;conflict:boolean;secondaryQuote:string};
export type Question={id:string;category:string;text:string;selected:boolean;priority:number};
export type Project={id:string;title:string;client_name:string;client_email:string;original:string;points:Point[];questions:Question[];brief:string;version:number;updated_at:string;mode:string};
export type AnswerRow={id:string;project_id:string;questions:Question[];answers:Record<string,string>;used_at:string};
