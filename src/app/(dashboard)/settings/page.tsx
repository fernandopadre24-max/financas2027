
"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useUser, useFirestore, useDoc, useMemoFirebase } from "@/firebase"
import { doc, setDoc, serverTimestamp } from "firebase/firestore"
import { useToast } from "@/hooks/use-toast"
import { Loader2, Settings as SettingsIcon, Save, RefreshCw, Type, Palette, Monitor, Layout, Sidebar as SidebarIcon } from "lucide-react"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"

const FONT_SIZE_STEPS = ["sm", "base", "lg", "xl"]

export default function SettingsPage() {
  const { user } = useUser()
  const db = useFirestore()
  const { toast } = useToast()
  const [loading, setLoading] = useState(false)

  const userDocRef = useMemoFirebase(() => {
    if (!db || !user) return null
    return doc(db, "users", user.uid)
  }, [db, user])

  const { data: profile, isLoading: loadingProfile } = useDoc(userDocRef)

  const [formData, setFormData] = useState({
    appTitle: "",
    fontSize: "base",
    fontFamily: "sans",
    bgColor: "default",
    sidebarStyle: "default",
    sidebarColor: "default",
    compactMode: false,
    showSummaryInHeader: true
  })

  useEffect(() => {
    if (profile) {
      setFormData({
        appTitle: profile.appTitle || "FinanceFlow",
        fontSize: profile.fontSize || "base",
        fontFamily: profile.fontFamily || "sans",
        bgColor: profile.bgColor || "default",
        sidebarStyle: profile.sidebarStyle || "default",
        sidebarColor: profile.sidebarColor || "default",
        compactMode: profile.compactMode || false,
        showSummaryInHeader: profile.showSummaryInHeader ?? true
      })
    }
  }, [profile])

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault()
    if (!userDocRef) return

    setLoading(true)
    try {
      await setDoc(userDocRef, {
        ...formData,
        updatedAt: serverTimestamp()
      }, { merge: true })
      
      toast({
        title: "Configurações salvas",
        description: "Suas preferências foram atualizadas com sucesso."
      })
    } catch (error) {
      console.error("Erro ao salvar configurações:", error)
      toast({
        variant: "destructive",
        title: "Erro ao salvar",
        description: "Não foi possível salvar suas configurações."
      })
    } finally {
      setLoading(false)
    }
  }

  const handleFontSizeSliderChange = (values: number[]) => {
    const index = values[0]
    setFormData({ ...formData, fontSize: FONT_SIZE_STEPS[index] })
  }

  const fontSizeIndex = FONT_SIZE_STEPS.indexOf(formData.fontSize)

  if (loadingProfile) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <Loader2 className="size-10 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <div className="w-full space-y-8 animate-in fade-in duration-500 pb-20">
      <div className="flex flex-col gap-2">
        <h2 className="text-3xl font-bold tracking-tight font-headline flex items-center gap-2">
          <SettingsIcon className="size-8 text-primary" /> Painel de Personalização
        </h2>
        <p className="text-muted-foreground">Deixe o seu FinanceFlow com a cara da sua empresa ou estilo pessoal.</p>
      </div>

      <form onSubmit={handleSaveSettings} className="space-y-6">
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3">
          {/* Identidade Visual */}
          <Card className="border-2 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Monitor className="size-5 text-primary" /> Identidade
              </CardTitle>
              <CardDescription>Configure o nome e a marca do sistema.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="appTitle">Nome do Aplicativo</Label>
                <Input 
                  id="appTitle" 
                  value={formData.appTitle} 
                  onChange={(e) => setFormData({...formData, appTitle: e.target.value})}
                  placeholder="Ex: Gestão Financeira"
                  className="border-2"
                />
              </div>
            </CardContent>
          </Card>

          {/* Tipografia Avançada */}
          <Card className="border-2 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Type className="size-5 text-primary" /> Tipografia e Fontes
              </CardTitle>
              <CardDescription>Escolha o estilo e tamanho das letras.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6 pt-4">
              <div className="space-y-2">
                <Label>Família de Fonte</Label>
                <Select 
                  value={formData.fontFamily} 
                  onValueChange={(v) => setFormData({...formData, fontFamily: v})}
                >
                  <SelectTrigger className="border-2">
                    <SelectValue placeholder="Selecione a fonte" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sans">Inter (Padrão Moderno)</SelectItem>
                    <SelectItem value="poppins">Poppins (Geométrica)</SelectItem>
                    <SelectItem value="roboto">Roboto (Sistêmica)</SelectItem>
                    <SelectItem value="opensans">Open Sans (Limpa)</SelectItem>
                    <SelectItem value="montserrat">Montserrat (Elegante)</SelectItem>
                    <SelectItem value="serif">Clássica (Serifada)</SelectItem>
                    <SelectItem value="playfair">Playfair (Luxo/Serif)</SelectItem>
                    <SelectItem value="jetbrains">JetBrains (Dados/Técnica)</SelectItem>
                    <SelectItem value="mono">Monoespaçada (Focada)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-4">
                <Label>Tamanho da Fonte</Label>
                <div className="flex justify-between text-[10px] font-bold text-muted-foreground uppercase px-1">
                  <span>Pequena</span>
                  <span>Média</span>
                  <span>Grande</span>
                  <span>Extra</span>
                </div>
                <Slider 
                  value={[fontSizeIndex]} 
                  onValueChange={handleFontSizeSliderChange}
                  max={3} 
                  step={1}
                  className="py-2"
                />
              </div>
            </CardContent>
          </Card>

          {/* Estilo do Menu Lateral */}
          <Card className="border-2 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <SidebarIcon className="size-5 text-primary" /> Menu Lateral
              </CardTitle>
              <CardDescription>Personalize o formato e as cores do menu.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Modelo de Layout</Label>
                <Select 
                  value={formData.sidebarStyle} 
                  onValueChange={(v) => setFormData({...formData, sidebarStyle: v as any})}
                >
                  <SelectTrigger className="border-2">
                    <SelectValue placeholder="Selecione o layout" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="default">Padrão Lateral</SelectItem>
                    <SelectItem value="floating">Flutuante (Moderno)</SelectItem>
                    <SelectItem value="inset">Embutido (Dashboard)</SelectItem>
                    <SelectItem value="glass">Vidro (Glassmorphism)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Cor do Menu</Label>
                <Select 
                  value={formData.sidebarColor} 
                  onValueChange={(v) => setFormData({...formData, sidebarColor: v})}
                >
                  <SelectTrigger className="border-2">
                    <SelectValue placeholder="Selecione a cor" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="default">Suave (Neutro)</SelectItem>
                    <SelectItem value="primary">Primário (Vibrante)</SelectItem>
                    <SelectItem value="dark">Escuro Profundo</SelectItem>
                    <SelectItem value="light">Branco Limpo</SelectItem>
                    <SelectItem value="midnight">Azul Noturno</SelectItem>
                    <SelectItem value="emerald">Verde Esmeralda</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {/* Cores de Fundo Avançadas */}
          <Card className="border-2 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Palette className="size-5 text-primary" /> Cores de Fundo
              </CardTitle>
              <CardDescription>Escolha a tonalidade predominante das telas.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Paleta de Fundo</Label>
                <Select 
                  value={formData.bgColor} 
                  onValueChange={(v) => setFormData({...formData, bgColor: v})}
                >
                  <SelectTrigger className="border-2">
                    <SelectValue placeholder="Selecione a cor" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="default">Cinza Suave (Padrão)</SelectItem>
                    <SelectItem value="pure-white">Branco Puro</SelectItem>
                    <SelectItem value="lavender">Lavanda Suave</SelectItem>
                    <SelectItem value="emerald-tint">Toque de Menta</SelectItem>
                    <SelectItem value="blue-tint">Toque de Gelo</SelectItem>
                    <SelectItem value="rose-tint">Toque de Rosa</SelectItem>
                    <SelectItem value="amber-tint">Toque de Âmbar</SelectItem>
                    <SelectItem value="slate-tint">Toque de Ardósia</SelectItem>
                    <SelectItem value="mint-fresh">Verde Fresh</SelectItem>
                    <SelectItem value="sky-clear">Céu Limpo</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="p-4 rounded-xl border-2 border-dashed flex items-center justify-center gap-2 text-sm font-medium opacity-60">
                <div className="size-4 rounded-full bg-primary" /> Exemplo de Tema Selecionado
              </div>
            </CardContent>
          </Card>

          {/* Comportamento e Extras */}
          <Card className="border-2 shadow-sm lg:col-span-2 xl:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Layout className="size-5 text-primary" /> Comportamento da Interface
              </CardTitle>
              <CardDescription>Ajustes finos de visualização de dados.</CardDescription>
            </CardHeader>
            <CardContent className="grid md:grid-cols-2 gap-8">
              <div className="flex items-center justify-between space-x-4 p-4 rounded-xl bg-muted/20 border">
                <div className="space-y-0.5">
                  <Label htmlFor="compactMode">Densidade de Dados (Modo Compacto)</Label>
                  <p className="text-[10px] text-muted-foreground">Reduz espaçamentos para exibir mais informações simultâneas.</p>
                </div>
                <Switch 
                  id="compactMode" 
                  checked={formData.compactMode}
                  onCheckedChange={(v) => setFormData({...formData, compactMode: v})}
                />
              </div>
              <div className="flex items-center justify-between space-x-4 p-4 rounded-xl bg-muted/20 border">
                <div className="space-y-0.5">
                  <Label htmlFor="showSummary">Resumo Dinâmico</Label>
                  <p className="text-[10px] text-muted-foreground">Exibe cartões de resumo (Entradas/Saídas) no topo de cada módulo.</p>
                </div>
                <Switch 
                  id="showSummary" 
                  checked={formData.showSummaryInHeader}
                  onCheckedChange={(v) => setFormData({...formData, showSummaryInHeader: v})}
                />
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="flex justify-end gap-3 pt-6 border-t sticky bottom-0 bg-background/95 backdrop-blur-md py-4 z-50">
          <Button type="button" variant="outline" onClick={() => window.location.reload()} className="border-2 h-11 px-6">
            <RefreshCw className="mr-2 size-4" /> Descartar Alterações
          </Button>
          <Button type="submit" className="bg-primary h-11 px-12 shadow-xl shadow-primary/20" disabled={loading}>
            {loading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Save className="mr-2 size-4" />}
            Salvar Preferências
          </Button>
        </div>
      </form>
    </div>
  )
}
