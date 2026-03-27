
"use client"

import { useMemo, useState } from "react"
import { SummaryCardsContainer } from "@/components/dashboard/summary-cards"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Download, FileText, Calendar as CalendarIcon, ArrowRight, Loader2, PieChart } from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Area, AreaChart, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar, Cell } from "recharts"
import { useFirestore, useCollection, useUser, useMemoFirebase } from "@/firebase"
import { collection, query, orderBy } from "firebase/firestore"
import { format, subMonths, subYears, parseISO } from "date-fns"
import { ptBR } from "date-fns/locale"
import { useToast } from "@/hooks/use-toast"

type TimeRange = 'monthly' | 'quarterly' | 'yearly'

export default function ReportsPage() {
  const db = useFirestore()
  const { user } = useUser()
  const { toast } = useToast()
  const [range, setRange] = useState<TimeRange>('monthly')
  const [isExportingPDF, setIsExportingPDF] = useState(false)

  const transactionsQuery = useMemoFirebase(() => {
    if (!db || !user) return null
    return query(
      collection(db, "users", user.uid, "transactions"),
      orderBy("transactionDate", "desc")
    )
  }, [db, user])

  const accountsQuery = useMemoFirebase(() => {
    if (!db || !user) return null
    return query(collection(db, "users", user.uid, "accounts"))
  }, [db, user])

  const categoriesQuery = useMemoFirebase(() => {
    if (!db || !user) return null
    return query(collection(db, "users", user.uid, "categories"))
  }, [db, user])

  const { data: transactions, isLoading: loadingTx } = useCollection(transactionsQuery)
  const { data: accounts, isLoading: loadingAcc } = useCollection(accountsQuery)
  const { data: categories } = useCollection(categoriesQuery)

  const totalIncome = transactions?.filter(t => t.type === 'income' && t.status === 'cleared').reduce((acc, t) => acc + (t.amount || 0), 0) || 0
  const totalExpense = transactions?.filter(t => t.type === 'expense' && t.status === 'cleared').reduce((acc, t) => acc + (t.amount || 0), 0) || 0
  const currentBalance = accounts?.reduce((acc, a) => acc + (a.currentBalance || 0), 0) || 0

  const handleExportCSV = () => {
    if (!transactions || transactions.length === 0) {
      toast({
        title: "Nada para exportar",
        description: "Não há dados de transações para gerar o relatório.",
        variant: "destructive"
      })
      return
    }

    const headers = ["Data", "Descricao", "Tipo", "Valor", "Conta", "Categoria"]
    const rows = transactions.map(tx => {
      const account = accounts?.find(a => a.id === tx.accountId)?.name || ""
      const category = categories?.find(c => c.id === tx.categoryId)?.name || ""
      return [
        tx.transactionDate,
        tx.description.replace(/,/g, " "),
        tx.type === 'income' ? 'Receita' : 'Despesa',
        tx.amount.toString(),
        account.replace(/,/g, " "),
        category.replace(/,/g, " ")
      ]
    })

    const csvContent = [headers, ...rows].map(e => e.join(",")).join("\n")
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.setAttribute("href", url)
    link.setAttribute("download", `relatorio-financeiro-${new Date().toISOString().split('T')[0]}.csv`)
    link.style.visibility = 'hidden'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)

    toast({
      title: "Relatório Gerado",
      description: "O arquivo CSV foi baixado com sucesso."
    })
  }

  const handleExportPDF = async () => {
    if (!transactions || transactions.length === 0) {
      toast({
        title: "Nada para exportar",
        description: "Não há dados de transações para gerar o relatório.",
        variant: "destructive"
      })
      return
    }

    setIsExportingPDF(true)
    try {
      const { default: jsPDF } = await import('jspdf')
      const { default: autoTable } = await import('jspdf-autotable')

      const doc = new jsPDF()
      
      // Cabeçalho do PDF
      doc.setFontSize(22)
      doc.setTextColor(103, 58, 183) // Cor Primária #673AB7
      doc.text("FinanceFlow", 14, 22)
      
      doc.setFontSize(10)
      doc.setTextColor(100)
      doc.text(`Relatório Financeiro Consolidado`, 14, 30)
      doc.text(`Data de Emissão: ${new Date().toLocaleDateString('pt-BR')}`, 14, 35)

      // Seção de Resumo
      doc.setFontSize(14)
      doc.setTextColor(0)
      doc.text("Resumo de Saldos", 14, 50)
      
      doc.setFontSize(11)
      doc.text(`Total de Entradas: ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(totalIncome)}`, 14, 58)
      doc.text(`Total de Saídas: ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(totalExpense)}`, 14, 64)
      doc.setFont("helvetica", "bold")
      doc.text(`Saldo Líquido: ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(currentBalance)}`, 14, 72)
      doc.setFont("helvetica", "normal")

      // Tabela de Transações
      const tableHeaders = [["Data", "Descrição", "Tipo", "Valor", "Conta", "Categoria"]]
      const tableData = transactions.map(tx => {
        const account = accounts?.find(a => a.id === tx.accountId)?.name || "N/A"
        const category = categories?.find(c => c.id === tx.categoryId)?.name || "N/A"
        return [
          new Date(tx.transactionDate).toLocaleDateString('pt-BR', { timeZone: 'UTC' }),
          tx.description,
          tx.type === 'income' ? 'Entrada' : 'Saída',
          new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(tx.amount),
          account,
          category
        ]
      })

      autoTable(doc, {
        startY: 85,
        head: tableHeaders,
        body: tableData,
        theme: 'grid',
        headStyles: { fillColor: [103, 58, 183], textColor: [255, 255, 255] },
        styles: { fontSize: 8 },
        columnStyles: {
          3: { fontStyle: 'bold' }
        }
      })

      doc.save(`financeflow-relatorio-${new Date().toISOString().split('T')[0]}.pdf`)

      toast({
        title: "Relatório PDF Gerado",
        description: "O arquivo PDF foi baixado com sucesso."
      })
    } catch (error) {
      console.error("Erro ao gerar PDF:", error)
      toast({
        title: "Erro na exportação",
        description: "Ocorreu um problema ao gerar o arquivo PDF.",
        variant: "destructive"
      })
    } finally {
      setIsExportingPDF(false)
    }
  }

  const chartData = useMemo(() => {
    if (!transactions) return []

    let dataPoints: any[] = []
    const now = new Date()

    if (range === 'monthly') {
      dataPoints = Array.from({ length: 6 }).map((_, i) => {
        const date = subMonths(now, 5 - i)
        return {
          label: format(date, 'MMM', { locale: ptBR }),
          month: date.getMonth(),
          year: date.getFullYear(),
          income: 0,
          expense: 0
        }
      })
    } else if (range === 'quarterly') {
      dataPoints = Array.from({ length: 4 }).map((_, i) => {
        const date = subMonths(now, (3 - i) * 3)
        const quarter = Math.floor(date.getMonth() / 3) + 1
        return {
          label: `${quarter}º Trim`,
          quarter,
          year: date.getFullYear(),
          income: 0,
          expense: 0
        }
      })
    } else {
      dataPoints = Array.from({ length: 3 }).map((_, i) => {
        const date = subYears(now, 2 - i)
        return {
          label: format(date, 'yyyy'),
          year: date.getFullYear(),
          income: 0,
          expense: 0
        }
      })
    }

    transactions.forEach(tx => {
      const txDate = parseISO(tx.transactionDate)
      const txYear = txDate.getFullYear()
      const txMonth = txDate.getMonth()

      dataPoints.forEach(p => {
        let match = false
        if (range === 'monthly') {
          match = txMonth === p.month && txYear === p.year
        } else if (range === 'quarterly') {
          const txQuarter = Math.floor(txMonth / 3) + 1
          match = txQuarter === p.quarter && txYear === p.year
        } else {
          match = txYear === p.year
        }

        if (match) {
          if (tx.type === 'income') p.income += tx.amount
          else p.expense += tx.amount
        }
      })
    })

    return dataPoints
  }, [transactions, range])

  const categoryBreakdown = useMemo(() => {
    if (!transactions || !categories) return []

    const expenseMap: Record<string, number> = {}
    transactions
      .filter(t => t.type === 'expense')
      .forEach(t => {
        expenseMap[t.categoryId] = (expenseMap[t.categoryId] || 0) + t.amount
      })

    return Object.entries(expenseMap)
      .map(([catId, amount]) => ({
        name: categories.find(c => c.id === catId)?.name || "Outros",
        value: amount
      }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8)
  }, [transactions, categories])

  const topExpenses = categoryBreakdown.slice(0, 4)
  const maxExpenseVal = topExpenses.length > 0 ? topExpenses[0].value : 1

  if (!user) return null

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-3xl font-bold tracking-tight font-headline">Relatórios e Análises</h2>
            <p className="text-muted-foreground">Analise seu comportamento financeiro real.</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="h-11 border-2" onClick={handleExportCSV}>
              <Download className="mr-2 size-4" /> Exportar CSV
            </Button>
            <Button 
              variant="outline" 
              className="h-11 border-2" 
              onClick={handleExportPDF}
              disabled={isExportingPDF}
            >
              {isExportingPDF ? <Loader2 className="mr-2 size-4 animate-spin" /> : <FileText className="mr-2 size-4" />}
              Exportar PDF
            </Button>
          </div>
        </div>

        <div className="sticky top-16 z-20 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 py-4 -mx-4 px-4 md:-mx-6 md:px-6 lg:-mx-8 lg:px-8 border-b border-t md:border-t-0">
          <SummaryCardsContainer 
            income={totalIncome} 
            expense={totalExpense} 
            balance={currentBalance} 
          />
        </div>
      </div>

      <Card className="border-2 shadow-sm overflow-hidden">
        <CardHeader className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b bg-muted/20 pb-6">
          <div>
            <CardTitle className="text-xl">Análise de Performance</CardTitle>
            <CardDescription>Comparativo real entre entradas e saídas.</CardDescription>
          </div>
          <div className="flex items-center gap-2 bg-background border p-1 rounded-lg">
            <Button 
              variant={range === 'monthly' ? "secondary" : "ghost"} 
              size="sm" 
              onClick={() => setRange('monthly')}
              className={range === 'monthly' ? "shadow-sm bg-primary text-primary-foreground hover:bg-primary/90" : ""}
            >
              Mensal
            </Button>
            <Button 
              variant={range === 'quarterly' ? "secondary" : "ghost"} 
              size="sm" 
              onClick={() => setRange('quarterly')}
              className={range === 'quarterly' ? "shadow-sm bg-primary text-primary-foreground hover:bg-primary/90" : ""}
            >
              Trimestral
            </Button>
            <Button 
              variant={range === 'yearly' ? "secondary" : "ghost"} 
              size="sm" 
              onClick={() => setRange('yearly')}
              className={range === 'yearly' ? "shadow-sm bg-primary text-primary-foreground hover:bg-primary/90" : ""}
            >
              Anual
            </Button>
          </div>
        </CardHeader>
        <CardContent className="pt-6">
          {loadingTx ? (
            <div className="h-[400px] flex items-center justify-center">
              <Loader2 className="size-8 animate-spin text-primary" />
            </div>
          ) : (
            <Tabs defaultValue="overview" className="space-y-6">
              <div className="flex justify-between items-center">
                <TabsList className="grid w-full max-w-[400px] grid-cols-2 border shadow-inner bg-muted/50">
                  <TabsTrigger value="overview" className="data-[state=active]:bg-background data-[state=active]:shadow-sm">Visão Geral</TabsTrigger>
                  <TabsTrigger value="categories" className="data-[state=active]:bg-background data-[state=active]:shadow-sm">Categorias</TabsTrigger>
                </TabsList>
                <div className="hidden sm:flex items-center gap-2 text-sm text-muted-foreground bg-muted/30 px-3 py-1.5 rounded-full border">
                  <CalendarIcon className="size-4" /> 
                  <span className="font-medium">
                    {range === 'monthly' ? "Últimos 6 meses" : range === 'quarterly' ? "Últimos 4 trimestres" : "Últimos 3 anos"}
                  </span>
                </div>
              </div>
              
              <TabsContent value="overview" className="mt-0 outline-none">
                <div className="h-[400px] w-full mt-4 bg-background/50 rounded-xl p-4 border border-dashed">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData}>
                      <defs>
                        <linearGradient id="colorIncome" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="rgb(16, 185, 129)" stopOpacity={0.2}/>
                          <stop offset="95%" stopColor="rgb(16, 185, 129)" stopOpacity={0}/>
                        </linearGradient>
                        <linearGradient id="colorExpense" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="rgb(225, 29, 72)" stopOpacity={0.2}/>
                          <stop offset="95%" stopColor="rgb(225, 29, 72)" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--muted-foreground) / 0.1)" />
                      <XAxis 
                        dataKey="label" 
                        axisLine={false} 
                        tickLine={false} 
                        tick={{fill: 'hsl(var(--muted-foreground))', fontSize: 12}}
                      />
                      <YAxis 
                        axisLine={false} 
                        tickLine={false} 
                        tickFormatter={(val) => `R$${val}`}
                        tick={{fill: 'hsl(var(--muted-foreground))', fontSize: 12}}
                      />
                      <Tooltip 
                        contentStyle={{ 
                          borderRadius: '12px', 
                          backgroundColor: 'hsl(var(--card))',
                          border: '1px solid hsl(var(--border))', 
                          boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' 
                        }}
                        itemStyle={{ color: 'hsl(var(--foreground))' }}
                        formatter={(value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)}
                      />
                      <Area 
                        type="monotone" 
                        dataKey="income" 
                        name="Entradas"
                        stroke="rgb(16, 185, 129)" 
                        strokeWidth={4}
                        fillOpacity={1} 
                        fill="url(#colorIncome)" 
                        animationDuration={1000}
                      />
                      <Area 
                        type="monotone" 
                        dataKey="expense" 
                        name="Saídas"
                        stroke="rgb(225, 29, 72)" 
                        strokeWidth={4}
                        fillOpacity={1} 
                        fill="url(#colorExpense)" 
                        animationDuration={1000}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </TabsContent>
              
              <TabsContent value="categories" className="mt-0 outline-none">
                <div className="h-[400px] w-full mt-4 bg-background/50 rounded-xl p-4 border border-dashed">
                  {categoryBreakdown.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={categoryBreakdown} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="hsl(var(--muted-foreground) / 0.1)" />
                        <XAxis type="number" hide />
                        <YAxis 
                          dataKey="name" 
                          type="category" 
                          axisLine={false} 
                          tickLine={false} 
                          width={120}
                          tick={{fill: 'hsl(var(--foreground))', fontSize: 12, fontWeight: 500}}
                        />
                        <Tooltip 
                          cursor={{fill: 'hsl(var(--muted) / 0.5)'}}
                          contentStyle={{ 
                            borderRadius: '12px', 
                            backgroundColor: 'hsl(var(--card))',
                            border: '1px solid hsl(var(--border))'
                          }}
                          formatter={(value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)}
                        />
                        <Bar dataKey="value" name="Total Gasto" radius={[0, 4, 4, 0]}>
                          {categoryBreakdown.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={`hsl(var(--primary) / ${1 - index * 0.1})`} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center text-muted-foreground gap-2">
                      <PieChart className="size-12 opacity-20" />
                      <p>Nenhuma despesa para analisar no momento.</p>
                    </div>
                  )}
                </div>
              </TabsContent>
            </Tabs>
          )}
        </CardContent>
      </Card>
      
      <div className="grid gap-6 md:grid-cols-2">
        <Card className="border-2 shadow-sm">
          <CardHeader className="bg-muted/10 border-b">
            <CardTitle className="text-lg flex items-center gap-2">
              <PieChart className="size-5 text-primary" />
              Ranking de Gastos
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 pt-6">
            {loadingTx ? (
              <div className="flex justify-center py-8">
                <Loader2 className="size-6 animate-spin text-primary" />
              </div>
            ) : topExpenses.length > 0 ? (
              topExpenses.map((item, idx) => (
                <div key={item.name} className="space-y-2 group">
                  <div className="flex justify-between text-sm">
                    <span className="font-semibold">{item.name}</span>
                    <span className="font-bold text-rose-600 dark:text-rose-400">
                      {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(item.value)}
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-muted rounded-full overflow-hidden border shadow-inner">
                    <div 
                      className="h-full bg-primary transition-all duration-1000 ease-out" 
                      style={{ 
                        width: `${(item.value / maxExpenseVal) * 100}%`,
                        opacity: 1 - (idx * 0.15)
                      }} 
                    />
                  </div>
                </div>
              ))
            ) : (
              <p className="text-center text-muted-foreground py-8 text-sm italic">Nenhuma despesa registrada no período.</p>
            )}
          </CardContent>
        </Card>
        
        <Card className="border-2 shadow-sm">
          <CardHeader className="bg-muted/10 border-b">
            <CardTitle className="text-lg">Insights Financeiros</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 pt-6">
            <div className="bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/50 p-4 rounded-xl flex items-center gap-4 transition-all hover:bg-emerald-100/50 dark:hover:bg-emerald-950/40">
              <div className="bg-emerald-600 text-white p-2.5 rounded-xl shadow-lg shadow-emerald-600/20">
                <ArrowRight className="size-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-emerald-800 dark:text-emerald-300">Saldo Consolidado</p>
                <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">Seu saldo atual somando todas as contas é de {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(currentBalance)}.</p>
              </div>
            </div>
            <div className="bg-blue-50 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/50 p-4 rounded-xl flex items-center gap-4 transition-all hover:bg-blue-100/50 dark:hover:bg-blue-950/40">
              <div className="bg-blue-600 text-white p-2.5 rounded-xl shadow-lg shadow-blue-600/20">
                <FileText className="size-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-blue-800 dark:text-blue-300">Resumo de Fluxo</p>
                <p className="text-xs text-blue-600 dark:text-blue-400 font-medium">
                  {totalIncome > totalExpense 
                    ? "Excelente! Suas receitas superaram as despesas no histórico geral." 
                    : "Atenção: Suas despesas acumuladas estão próximas do limite das suas receitas."}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
