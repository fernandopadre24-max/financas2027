
"use client"

import { useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import { AppSidebar } from "@/components/dashboard/app-sidebar"
import { SidebarInset, SidebarTrigger } from "@/components/ui/sidebar"
import { Separator } from "@/components/ui/separator"
import { useUser, useFirestore, useDoc, useMemoFirebase } from "@/firebase"
import { Loader2 } from "lucide-react"
import { ThemeToggle } from "@/components/theme-toggle"
import { CalculatorDialog } from "@/components/dashboard/calculator-dialog"
import { doc } from "firebase/firestore"
import { cn } from "@/lib/utils"

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { user, loading } = useUser()
  const db = useFirestore()
  const router = useRouter()

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login')
    }
  }, [user, loading, router])

  const userDocRef = useMemoFirebase(() => {
    if (!db || !user) return null
    return doc(db, "users", user.uid)
  }, [db, user])

  const { data: profile } = useDoc(userDocRef)

  const dynamicStyles = useMemo(() => {
    if (!profile) return {
      fontSizeClass: 'text-[14px]',
      fontFamilyClass: 'font-sans',
      bgClass: 'bg-muted/20',
      appTitle: "FinanceFlow",
      compactClass: "space-y-8"
    }
    
    const fontSizes: Record<string, string> = {
      'sm': 'text-[13px]',
      'base': 'text-[14px]',
      'lg': 'text-[16px]',
      'xl': 'text-[18px]'
    }

    const fontFamilies: Record<string, string> = {
      'sans': 'font-sans',
      'serif': 'font-serif',
      'mono': 'font-mono',
      'poppins': 'font-poppins',
      'roboto': 'font-roboto',
      'montserrat': 'font-montserrat',
      'playfair': 'font-playfair',
      'jetbrains': 'font-jetbrains',
      'opensans': 'font-opensans'
    }

    const bgColors: Record<string, string> = {
      'default': 'bg-muted/20',
      'pure-white': 'bg-white',
      'lavender': 'bg-[#f5f0ff]',
      'emerald-tint': 'bg-[#f0f9f4]',
      'blue-tint': 'bg-[#f0f4f9]',
      'rose-tint': 'bg-[#fff0f3]',
      'amber-tint': 'bg-[#fffaf0]',
      'slate-tint': 'bg-[#f8fafc]',
      'mint-fresh': 'bg-[#e6fffa]',
      'sky-clear': 'bg-[#eef2ff]'
    }

    return {
      fontSizeClass: fontSizes[profile.fontSize || 'base'],
      fontFamilyClass: fontFamilies[profile.fontFamily || 'sans'],
      bgClass: bgColors[profile.bgColor || 'default'],
      appTitle: profile.appTitle || "FinanceFlow",
      compactClass: profile.compactMode ? "space-y-4" : "space-y-8"
    }
  }, [profile])

  if (loading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="size-10 animate-spin text-primary" />
          <p className="text-muted-foreground animate-pulse">Sincronizando dados...</p>
        </div>
      </div>
    )
  }

  if (!user) return null

  return (
    <div className={cn("flex min-h-screen bg-background transition-all duration-300", dynamicStyles.fontSizeClass, dynamicStyles.fontFamilyClass)}>
      <AppSidebar />
      <SidebarInset className="flex-1 w-full overflow-hidden">
        <header className="flex h-16 shrink-0 items-center gap-2 border-b bg-card/50 backdrop-blur-sm sticky top-0 z-30 px-4">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-2 h-4" />
          <div className="flex-1 overflow-hidden">
            <h1 className="text-lg font-semibold font-headline text-primary truncate">
              {dynamicStyles.appTitle}
            </h1>
          </div>
          <div className="flex items-center gap-2 sm:gap-4">
            <CalculatorDialog />
            <ThemeToggle />
            <div className="h-8 w-8 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold text-xs border border-primary/20 shrink-0">
              {user.displayName?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || 'FL'}
            </div>
          </div>
        </header>
        <main className={cn("flex-1 overflow-auto transition-colors duration-500", dynamicStyles.bgClass)}>
          <div className={cn("w-full px-4 md:px-6 lg:px-8 py-8 animate-in fade-in duration-500 max-w-none mx-auto", dynamicStyles.compactClass)}>
            {children}
          </div>
        </main>
      </SidebarInset>
    </div>
  )
}
