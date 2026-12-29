import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {title:"BriefReady — Clarify, Align, Deliver",description:"Transform vague requests into evidence-verified project briefs.",icons:{icon:"/mark.svg"}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
