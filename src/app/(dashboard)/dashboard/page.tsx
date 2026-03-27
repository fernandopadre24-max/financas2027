
"use client"

import { SummaryCardsContainer } from "@/components/dashboard/summary-cards"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { 
  Bar, 
  BarChart, 
  ResponsiveContainer, 
  XAxis, 
  YAxis, 
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend
} from "recharts"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { useFirestore, useCollection, useUser, useMemoFirebase } from "@/firebase"
import { collection, query, orderBy } from "firebase/firestore"
import { Loader2, TrendingDown, CheckCircle2, Clock, Landmark, Building2, Hash } from "lucide-react"
import { useMemo } from "react"

export default function DashboardPage() {
  const db = useFirestore()
  const { user } = useUser()

  const accountsQuery = useMemoFirebase(() => {
    if (!db || !user) return null
    return query(collection(db, "users", user.uid, "accounts"), orderBy("name"))
  }, [db, user])

  const transactionsQuery = useMemoFirebase(() => {
    if (!db || !user) return null
    return query(
      collection(db, "users", user.uid, "transactions"),
      orderBy("transactionDate", "desc")
    )
  }, [db, user])

  const categoriesQuery = useMemoFirebase(() => {
    if (!db || !user) return null
    return query(collection(db, "users", user.uid, "categories"))
  }, [db, user])

  const { data: accounts, isLoading: loadingAccounts } = useCollection(accountsQuery)
  const { data: allTransactions, isLoading: loadingTransactions } = useCollection(transactionsQuery)
  const { data: categories } = useCollection(categoriesQuery)

  const totalBalance = accounts?.reduce((acc, curr: any) => acc + (curr.currentBalance || 0), 0) || 0
  
  const totalIncome = allTransactions?.filter(t => t.type === 'income' && t.status === 'cleared').reduce((acc, curr) => acc + curr.amount, 0) || 0
  const totalExpense = allTransactions?.filter(t => t.type === 'expense' && t.status === 'cleared').reduce((acc, curr) => acc + curr.amount, 0) || 0

  const recentTransactions = allTransactions?.slice(0, 5) || []

  // Gastos por Categoria
  const expenseByCategory = useMemo(() => {
    if (!allTransactions || !categories) return []

    const expenseMap: Record<string, number> = {}
    allTransactions
      .filter(t => t.type === 'expense' && t.status === 'cleared')
      .forEach(t => {
        expenseMap[t.categoryId] = (expenseMap[t.categoryId] || 0) + t.amount
      })

    return Object.entries(expenseMap)
      .map(([catId, amount]) => ({
        name: categories.find(c => c.id === catId)?.name || "Outros",
        value: amount
      }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 5) // Top 5
  }, [allTransactions, categories])

  const COLORS = [
    'hsl(var(--primary))',
    'hsl(var(--chart-2))',
    'hsl(var(--chart-3))',
    'hsl(var(--chart-4))',
    'hsl(var(--chart-5))'
  ]

  if (!user) return null

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-8">
        <div>
          <h2 className="text-3xl font-bold tracking-tight mb-4 font-headline text-primary">Visão Geral</h2>
        </div>
        
        <div className="sticky top-16 z-20 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 py-4 -mx-4 px-4 md:-mx-6 md:px-6 lg:-mx-8 lg:px-8 border-b border-t md:border-t-0">
          <SummaryCardsContainer income={totalIncome} expense={totalExpense} balance={totalBalance} />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
        <Card className="col-span-4 border-2">
          <CardHeader>
            <CardTitle>Saldos por Instituição</CardTitle>
            <CardDescription>Distribuição de capital entre suas contas.</CardDescription>
          </CardHeader>
          <CardContent className="h-[350px]">
            {loadingAccounts ? (
              <div className="h-full flex items-center justify-center">
                <Loader2 className="size-8 animate-spin text-primary" />
              </div>
            ) : accounts && accounts.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={accounts}>
                  <XAxis 
                    dataKey="name" 
                    fontSize={12} 
                    tickLine={false} 
                    axisLine={false} 
                    tick={{fill: 'hsl(var(--muted-foreground))'}}
                  />
                  <YAxis 
                    fontSize={12} 
                    tickLine={false} 
                    axisLine={false} 
                    tickFormatter={(value) => `R$${value}`} 
                    tick={{fill: 'hsl(var(--muted-foreground))'}}
                  />
                  <Tooltip 
                    cursor={{fill: 'hsl(var(--primary) / 0.1)'}} 
                    contentStyle={{ 
                      backgroundColor: 'hsl(var(--card))', 
                      borderColor: 'hsl(var(--border))',
                      color: 'hsl(var(--foreground))',
                      borderRadius: '8px'
                    }}
                    itemStyle={{ color: 'hsl(var(--foreground))' }}
                    formatter={(value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)}
                  />
                  <Bar dataKey="currentBalance" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-muted-foreground text-center px-4 gap-2">
                <TrendingDown className="size-8 opacity-20" />
                <p>Nenhuma conta cadastrada para exibir o gráfico.</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="col-span-3 border-2">
          <CardHeader>
            <CardTitle>Gastos por Categoria</CardTitle>
            <CardDescription>Onde você está investindo seu dinheiro.</CardDescription>
          </CardHeader>
          <CardContent className="h-[350px]">
            {loadingTransactions ? (
              <div className="h-full flex items-center justify-center">
                <Loader2 className="size-8 animate-spin text-primary" />
              </div>
            ) : expenseByCategory.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={expenseByCategory}
                    cx="50%"
                    cy="45%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {expenseByCategory.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} stroke="transparent" />
                    ))}
                  </Pie>
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: 'hsl(var(--card))', 
                      borderColor: 'hsl(var(--border))',
                      borderRadius: '8px'
                    }}
                    formatter={(value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)}
                  />
                  <Legend verticalAlign="bottom" height={36}/>
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-muted-foreground text-center px-4 gap-2">
                <TrendingDown className="size-8 opacity-20" />
                <p>Registre despesas e categorias para ver o detalhamento.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="border-2">
        <CardHeader>
          <CardTitle>Últimas Movimentações</CardTitle>
          <CardDescription>Suas transações mais recentes em todas as contas.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Descrição</TableHead>
                <TableHead>Banco</TableHead>
                <TableHead>Ag / Conta</TableHead>
                <TableHead>Data</TableHead>
                <TableHead>Valor</TableHead>
                <TableHead className="text-right">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loadingTransactions || loadingAccounts ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-24 text-center">
                    <Loader2 className="size-6 animate-spin mx-auto text-primary" />
                  </TableCell>
                </TableRow>
              ) : recentTransactions.length > 0 ? (
                recentTransactions.map((tx) => {
                  const account = accounts?.find(a => a.id === tx.accountId)
                  const isCleared = tx.status === 'cleared'
                  return (
                    <TableRow key={tx.id}>
                      <TableCell className="font-medium">
                        <span>{tx.description}</span>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1 text-xs">
                          <Building2 className="size-3 text-muted-foreground" />
                          {account?.bankName || "Dinheiro"}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col text-[10px] text-muted-foreground">
                          <span className="flex items-center gap-1 uppercase"><Hash className="size-2.5" /> Ag: {account?.agency || "-"}</span>
                          <span className="flex items-center gap-1 uppercase font-mono">{account?.accountNumber || "-"}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">{new Date(tx.transactionDate).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}</TableCell>
                      <TableCell className={tx.type === 'expense' ? "text-rose-600 dark:text-rose-400 font-semibold" : "text-emerald-600 dark:text-emerald-400 font-semibold"}>
                        {tx.type === 'expense' ? '- ' : '+ '}
                        {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(tx.amount)}
                      </TableCell>
                      <TableCell className="text-right">
                        {isCleared ? (
                          <Badge 
                            variant="outline" 
                            className={`h-7 border-2 ${tx.type === 'income' ? 'border-emerald-500 text-emerald-600 bg-emerald-50' : 'border-orange-500 text-orange-600 bg-orange-50'}`}
                          >
                            <CheckCircle2 className="size-3 mr-1" /> {tx.type === 'income' ? 'Recebido' : 'Pago'}
                          </Badge>
                        ) : (
                          <Badge variant="outline" className={`h-7 border-dashed ${tx.type === 'income' ? 'border-sky-400 text-sky-600 bg-sky-50' : 'border-rose-500 text-rose-600 bg-rose-50'}`}>
                            <Clock className="size-3 mr-1" /> {tx.type === 'income' ? 'A Receber' : 'A Pagar'}
                          </Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                    Nenhuma transação encontrada.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
