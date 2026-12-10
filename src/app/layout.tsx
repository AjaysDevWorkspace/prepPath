import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
export const metadata:Metadata={title:'PrepPath — Government Exam Preparation',description:'Practice government exams, review past papers, create private tests from PDFs, and learn from every attempt.'};
export default function RootLayout({children}:{children:ReactNode}){return <html lang="en"><body>{children}</body></html>}
