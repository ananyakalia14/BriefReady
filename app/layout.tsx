import type { Metadata } from "next";
import { Instrument_Serif } from "next/font/google";
import "./globals.css";
import Preloader from "./components/Preloader";
import { VenomTransitionProvider } from "@/components/ui/venom-transition";

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-instrument-serif",
  display: "swap",
});

export const metadata: Metadata = {title:"BriefReady — Clarify, Align, Deliver",description:"Transform vague requests into evidence-verified project briefs.",icons:{icon:"/mark.svg"}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en" className={instrumentSerif.variable}><body><VenomTransitionProvider><Preloader />{children}</VenomTransitionProvider></body></html>}
