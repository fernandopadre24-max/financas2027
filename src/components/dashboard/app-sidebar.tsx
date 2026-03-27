
"use client"

import * as React from "react"
import { 
  LayoutDashboard, 
  ArrowUpCircle, 
  ArrowDownCircle, 
  Wallet, 
  Tags, 
  BarChart3,
  LogOut,
  LogIn,
  User as UserIcon,
  Loader2,
  FileText,
  Clock,
  Settings,
  Scale
} from "lucide-react"
import { usePathname, useRouter } from "next/navigation"
import Link from "next/link"
import { useUser, useAuth, useFirestore, useDoc, useMemoFirebase } from "@/firebase"
import { signOut } from "firebase/auth"
import { doc } from "firebase/firestore"
import { cn } from "@/lib/utils"

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"

const items = [
  {
    title: "Dashboard",
    url: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    title: "Movimentações",
    url: "/daily",
    icon: Clock,
  },
  {
    title: "Receber",
    url: "/income",
    icon: ArrowUpCircle,
  },
  {
    title: "Pagar",
    url: "/payments",
    icon: ArrowDownCircle,
  },
  {
    title: "Extrato Geral",
    url: "/transactions",
    icon: FileText,
  },
  {
    title: "Acertos e Acordos",
    url: "/reconciliation",
    icon: Scale,
  },
  {
    title: "Contas e Bancos",
    url: "/accounts",
    icon: Wallet,
  },
  {
    title: "Categorias",
    url: "/categories",
    icon: Tags,
  },
  {
    title: "Relatórios",
    url: "/reports",
    icon: BarChart3,
  },
  {
    title: "Configurações",
    url: "/settings",
    icon: Settings,
  },
]

export function AppSidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const { user, loading } = useUser()
  const auth = useAuth()
  const db = useFirestore()

  const userDocRef = useMemoFirebase(() => {
    if (!db || !user) return null
    return doc(db, "users", user.uid)
  }, [db, user])

  const { data: profile } = useDoc(userDocRef)

  async function handleLogout() {
    if (!auth) return
    await signOut(auth)
    router.push('/login')
  }

  const appTitle = profile?.appTitle || "FinanceFlow"
  const sidebarStyle = profile?.sidebarStyle || "default"
  const sidebarColor = profile?.sidebarColor || "default"

  // Map user preference to Sidebar variants
  const sidebarVariant = (sidebarStyle === 'floating' || sidebarStyle === 'inset') 
    ? sidebarStyle as "floating" | "inset" 
    : "sidebar";

  // Additional style classes
  const styleClasses = cn(
    sidebarStyle === 'glass' && "bg-card/40 backdrop-blur-xl border-r-0 shadow-2xl",
    sidebarColor === 'primary' && "bg-primary text-primary-foreground border-primary/20",
    sidebarColor === 'dark' && "bg-slate-950 text-slate-100 border-slate-800",
    sidebarColor === 'light' && "bg-white text-slate-900 border-slate-200"
  )

  return (
    <Sidebar variant={sidebarVariant} collapsible="icon" className={styleClasses}>
      <SidebarHeader className="p-4">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className={cn(
            "p-2 rounded-lg shrink-0",
            sidebarColor === 'primary' ? "bg-white text-primary" : "bg-primary text-primary-foreground shadow-lg"
          )}>
            <BarChart3 className="size-6" />
          </div>
          <span className="text-xl font-bold font-headline tracking-tight group-data-[collapsible=icon]:hidden whitespace-nowrap">
            {appTitle}
          </span>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className={cn(
            "group-data-[collapsible=icon]:hidden text-[10px] uppercase font-bold tracking-widest",
            sidebarColor === 'primary' ? "text-primary-foreground/70" : "text-muted-foreground/70"
          )}>
            Navegação
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {items.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton 
                    asChild 
                    isActive={pathname === item.url}
                    tooltip={item.title}
                    className={cn(
                      "py-6 transition-all duration-200",
                      sidebarColor === 'primary' && "hover:bg-white/10 text-primary-foreground data-[active=true]:bg-white/20 data-[active=true]:text-white",
                      sidebarColor === 'dark' && "hover:bg-white/5 text-slate-300 data-[active=true]:bg-primary data-[active=true]:text-white"
                    )}
                  >
                    <Link href={item.url} className="flex items-center gap-3">
                      <item.icon className="size-5" />
                      <span className="font-semibold">{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="p-4">
        <SidebarMenu>
          {loading ? (
            <SidebarMenuItem>
              <SidebarMenuButton disabled>
                <Loader2 className="size-5 animate-spin" />
                <span className="font-medium group-data-[collapsible=icon]:hidden">Carregando...</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ) : user ? (
            <>
              <SidebarMenuItem>
                <div className={cn(
                  "flex items-center gap-3 px-2 py-3 group-data-[collapsible=icon]:hidden border-b mb-2",
                  sidebarColor === 'primary' ? "border-white/20" : "border-muted"
                )}>
                  <Avatar className="size-9 border-2 border-primary/20">
                    <AvatarImage src={user.photoURL || undefined} />
                    <AvatarFallback className={cn(
                      "font-bold",
                      sidebarColor === 'primary' ? "bg-white text-primary" : "bg-primary/10 text-primary"
                    )}>
                      {user.displayName?.charAt(0) || <UserIcon className="size-4" />}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex flex-col overflow-hidden">
                    <span className="text-sm font-bold truncate">{user.displayName || "Usuário"}</span>
                    <span className={cn(
                      "text-[10px] truncate",
                      sidebarColor === 'primary' ? "text-primary-foreground/60" : "text-muted-foreground"
                    )}>{user.email}</span>
                  </div>
                </div>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton 
                  tooltip="Encerrar Sessão" 
                  onClick={handleLogout}
                  className={cn(
                    sidebarColor === 'primary' ? "text-white hover:bg-rose-500/50" : "text-rose-500 hover:bg-rose-50"
                  )}
                >
                  <LogOut className="size-5" />
                  <span className="font-bold group-data-[collapsible=icon]:hidden">Sair do Sistema</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </>
          ) : (
            <SidebarMenuItem>
              <SidebarMenuButton asChild tooltip="Entrar">
                <Link href="/login">
                  <LogIn className="size-5 text-primary" />
                  <span className="font-medium group-data-[collapsible=icon]:hidden">Entrar</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )}
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}
