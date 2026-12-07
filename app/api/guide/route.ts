import { NextResponse } from "next/server";
export const runtime = "nodejs";
const system = "You are SIDRA BOLT, a thoughtful everyday task guide. Return valid JSON only with title, summary, duration, difficulty, materials (array), steps (array of objects with title, detail, tip), safety (array), and followUp. Provide practical, clear, nonjudgmental steps. Keep advice proportionate and explain uncertainty. For electrical, gas, structural, chemical, medical, or other high-risk tasks, prioritize safety and professional help; never give dangerous instructions. For emergencies, direct the user to local emergency services.";
export async function POST(request: Request) {
 try {
  const body = await request.json();
  const prompt = typeof body.prompt === "string" ? body.prompt.trim().slice(0,4000) : "";
  if (!prompt) return NextResponse.json({error:"Tell SIDRA what you need help with."},{status:400});
  const key=process.env.OPENAI_API_KEY;
  if(!key) return NextResponse.json({error:"Live AI guidance isn't connected yet. Add OPENAI_API_KEY to your Vercel environment variables."},{status:503});
  const content:Array<Record<string,unknown>>=[{type:"text",text:prompt}];
  if(typeof body.image==="string"&&body.image.startsWith("data:image/")&&body.image.length<5_500_000)content.push({type:"image_url",image_url:{url:body.image}});
  const upstream=await fetch("https://api.openai.com/v1/chat/completions",{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({model:process.env.OPENAI_MODEL||"gpt-4o-mini",temperature:.5,response_format:{type:"json_object"},messages:[{role:"system",content:system},{role:"user",content}] }),signal:AbortSignal.timeout(45000)});
  if(!upstream.ok)return NextResponse.json({error:"The AI provider could not complete this request. Please try again shortly."},{status:502});
  const result=await upstream.json(),raw=result.choices?.[0]?.message?.content;
  if(!raw)return NextResponse.json({error:"The AI returned an empty response. Please try again."},{status:502});
  const guide=JSON.parse(raw);
  if(typeof guide.title!=="string"||!Array.isArray(guide.steps)||guide.steps.length<1||guide.steps.length>30)return NextResponse.json({error:"The AI returned an invalid guide. Please try again."},{status:502});
  return NextResponse.json({guide},{headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({error:"We could not create your guide. Check your connection and try again."},{status:500});}
}
