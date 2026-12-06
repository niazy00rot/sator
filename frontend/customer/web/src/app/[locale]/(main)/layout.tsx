import { Suspense } from "react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";

export default function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <Suspense fallback={<div aria-hidden="true" className="h-[72px]" />}>
        <Navbar />
      </Suspense>
      {children}
      <Footer />
    </>
  );
}