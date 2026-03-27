
"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { BarChart3, Chrome, Loader2, Mail, Lock, UserPlus, LogIn } from "lucide-react"
import { useAuth, useFirestore, useUser } from "@/firebase"
import { signInWithPopup, GoogleAuthProvider, signInWithEmailAndPassword, createUserWithEmailAndPassword, setPersistence, browserLocalPersistence, browserSessionPersistence } from "firebase/auth"
import { doc, setDoc, serverTimestamp } from "firebase/firestore"
import { useRouter } from "next/navigation"
import { useToast } from "@/hooks/use-toast"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

export default function LoginPage() {
  const [loading, setLoading] = useState(false)
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [rememberMe, setRememberMe] = useState(true)
  const auth = useAuth()
  const db = useFirestore()
  const { user, loading: authLoading } = useUser()
  const router = useRouter()
  const { toast } = useToast()

  // Se o usuário já estiver logado, redireciona para o dashboard
  useEffect(() => {
    if (!authLoading && user) {
      router.push('/dashboard')
    }
  }, [user, authLoading, router])

  async function createUserProfile(user: any) {
    if (!db) return
    const userRef = doc(db, "users", user.uid)
    await setDoc(userRef, {
      id: user.uid,
      email: user.email,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      preferredCurrency: "BRL"
    }, { merge: true })
  }

  async function handleGoogleLogin() {
    if (!auth) return
    setLoading(true)
    
    try {
      // Configura a persistência com base na escolha do usuário
      await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence)
      
      const provider = new GoogleAuthProvider()
      const result = await signInWithPopup(auth, provider)
      await createUserProfile(result.user)
      router.push('/dashboard')
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Erro na Autenticação",
        description: "Não foi possível entrar com o Google."
      })
    } finally {
      setLoading(false)
    }
  }

  async function handleEmailLogin(e: React.FormEvent) {
    e.preventDefault()
    if (!auth) return
    setLoading(true)
    try {
      // Configura a persistência antes do login
      await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence)
      
      await signInWithEmailAndPassword(auth, email, password)
      router.push('/dashboard')
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Falha no Login",
        description: "E-mail ou senha inválidos."
      })
    } finally {
      setLoading(false)
    }
  }

  async function handleEmailSignUp(e: React.FormEvent) {
    e.preventDefault()
    if (!auth) return
    setLoading(true)
    try {
      const result = await createUserWithEmailAndPassword(auth, email, password)
      await createUserProfile(result.user)
      router.push('/dashboard')
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Erro ao Cadastrar",
        description: "Verifique se o e-mail é válido e a senha tem 6+ caracteres."
      })
    } finally {
      setLoading(false)
    }
  }

  if (authLoading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-background">
        <Loader2 className="size-10 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <Card className="w-full max-w-[400px] border-2 shadow-xl animate-in fade-in zoom-in duration-300">
        <CardHeader className="text-center space-y-4">
          <div className="flex justify-center">
            <div className="bg-primary text-primary-foreground p-3 rounded-2xl shadow-lg">
              <BarChart3 className="size-8" />
            </div>
          </div>
          <div>
            <CardTitle className="text-2xl font-bold font-headline">Finance<span className="text-primary">Flow</span></CardTitle>
            <CardDescription>Gerencie suas finanças com inteligência e simplicidade.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="py-2">
          <Tabs defaultValue="login" className="w-full">
            <TabsList className="grid w-full grid-cols-2 mb-6">
              <TabsTrigger value="login">Entrar</TabsTrigger>
              <TabsTrigger value="signup">Criar Conta</TabsTrigger>
            </TabsList>
            
            <TabsContent value="login">
              <form onSubmit={handleEmailLogin} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">E-mail</Label>
                  <Input id="email" type="email" placeholder="seu@email.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Senha</Label>
                  <Input id="password" type="password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} required />
                </div>
                
                <div className="flex items-center space-x-2 py-1">
                  <Checkbox 
                    id="remember" 
                    checked={rememberMe} 
                    onCheckedChange={(checked) => setRememberMe(checked as boolean)}
                  />
                  <label
                    htmlFor="remember"
                    className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                  >
                    Manter conectado
                  </label>
                </div>

                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <LogIn className="mr-2 size-4" />}
                  Entrar
                </Button>
              </form>
            </TabsContent>

            <TabsContent value="signup">
              <form onSubmit={handleEmailSignUp} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="signup-email">E-mail</Label>
                  <Input id="signup-email" type="email" placeholder="seu@email.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="signup-password">Senha</Label>
                  <Input id="signup-password" type="password" placeholder="Mínimo 6 caracteres" value={password} onChange={(e) => setPassword(e.target.value)} required />
                </div>
                <Button type="submit" className="w-full" variant="secondary" disabled={loading}>
                  {loading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <UserPlus className="mr-2 size-4" />}
                  Cadastrar
                </Button>
              </form>
            </TabsContent>
          </Tabs>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-background px-2 text-muted-foreground">Ou</span>
            </div>
          </div>

          <Button variant="outline" className="w-full border-2" onClick={handleGoogleLogin} disabled={loading}>
            {loading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Chrome className="mr-2 size-4 text-rose-500" />}
            Entrar com Google
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
