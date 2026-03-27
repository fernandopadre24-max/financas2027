
"use client"

import React, { useState, useEffect, Suspense } from "react"
import { SummaryCardsContainer } from "@/components/dashboard/summary-cards"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Search, Trash2, Edit2, Loader2, ArrowUpCircle, ArrowDownCircle, FileText, FilterX, Clock, Check, Landmark, Building2, Hash, List, ChevronDown, ChevronRight, Wallet, TrendingUp, Calendar, Percent, CreditCard, SlidersHorizontal, ChevronUp } from "lucide-react"
import { useFirestore, useCollection, useUser, useMemoFirebase } from "@/firebase"
import { collection, query, orderBy, doc, increment, runTransaction } from "firebase/firestore"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { 
  Dialog, 
  DialogContent, 
  DialogDescription, 
  DialogFooter, 
  DialogHeader, 
  DialogTitle 
} from "@/components/ui/dialog"
import { useToast } from "@/hooks/use-toast"
import { useSearchParams } from "next/navigation"
import { Progress } from "@/components/ui/progress"
import { cn } from "@/lib/utils"

function TransactionsContent() {
  const db = useFirestore()
  const { user } = useUser()
  const { toast } = useToast()
  const searchParams = useSearchParams()
  
  // Filtros
  const [searchTerm, setSearchTerm] = useState("")
  const [typeFilter, setTypeFilter] = useState("all")
  const [accountFilter, setAccountFilter] = useState(searchParams.get("accountId") || "all")
  const [categoryFilter, setCategoryFilter] = useState("all")
  const [paymentMethodFilter, setPaymentMethodFilter] = useState("all")
  const [statusFilter, setStatusFilter] = useState("all")
  const [startDate, setStartDate] = useState("")
  const [endDate, setEndDate] = useState("")
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false)
  
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const [editingTransaction, setEditingTransaction] = useState<any>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [expandedTxs, setExpandedTxs] = useState<Record<string, boolean>>({})

  useEffect(() => {
    const accId = searchParams.get("accountId")
    if (accId) setAccountFilter(accId)
  }, [searchParams])

  const transactionsQuery = useMemoFirebase(() => {
    if (!db || !user) return null
    return query(collection(db, "users", user.uid, "transactions"), orderBy("transactionDate", "desc"))
  }, [db, user])

  const { data: allTransactions, isLoading: loadingTransactions } = useCollection(transactionsQuery)

  const accountsQuery = useMemoFirebase(() => {
    if (!db || !user) return null
    return query(collection(db, "users", user.uid, "accounts"), orderBy("name"))
  }, [db, user])

  const { data: accounts } = useCollection(accountsQuery)

  const categoriesQuery = useMemoFirebase(() => {
    if (!db || !user) return null
    return query(collection(db, "users", user.uid, "categories"), orderBy("name"))
  }, [db, user])

  const { data: categories } = useCollection(categoriesQuery)

  async function handleClearTransaction(tx: any) {
    if (!db || !user) return
    try {
      await runTransaction(db, async (transaction) => {
        const txRef = doc(db, "users", user.uid, "transactions", tx.id)
        const accountRef = doc(db, "users", user.uid, "accounts", tx.accountId)
        const amount = Number(tx.amount)
        const balanceChange = tx.type === 'income' ? amount : -amount
        transaction.update(txRef, { status: "cleared", updatedAt: new Date().toISOString() })
        transaction.update(accountRef, { currentBalance: increment(balanceChange) })
      })
      toast({ title: "Confirmado", description: "Lançamento efetivado com sucesso." })
    } catch (error) {
      toast({ title: "Erro", description: "Falha ao processar.", variant: "destructive" })
    }
  }

  async function handleUpdateTransaction(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!db || !user || !editingTransaction) return
    setIsSubmitting(true)
    const formData = new FormData(event.currentTarget)
    const newAmount = Number(formData.get("amount") as string || "0")
    const newInterestRate = formData.get("interestRate") ? Number(formData.get("interestRate")) : null
    const newAccountId = formData.get("accountId") as string
    const newCategoryId = formData.get("categoryId") as string
    const newDescription = formData.get("description") as string
    const newDate = formData.get("date") as string

    try {
      await runTransaction(db, async (transaction) => {
        const txRef = doc(db, "users", user.uid, "transactions", editingTransaction.id)
        const oldTxSnap = await transaction.get(txRef)
        if (!oldTxSnap.exists()) return
        const oldData = oldTxSnap.data()
        if (oldData.status === 'cleared') {
          const oldAccountRef = doc(db, "users", user.uid, "accounts", oldData.accountId)
          const estorno = oldData.type === 'income' ? -oldData.amount : oldData.amount
          transaction.update(oldAccountRef, { currentBalance: increment(estorno) })
        }
        transaction.update(txRef, {
          description: newDescription,
          amount: newAmount,
          interestRate: newInterestRate,
          accountId: newAccountId,
          categoryId: newCategoryId,
          transactionDate: newDate,
          updatedAt: new Date().toISOString()
        })
        if (oldData.status === 'cleared') {
          const newAccountRef = doc(db, "users", user.uid, "accounts", newAccountId)
          const aplicacao = oldData.type === 'income' ? newAmount : -newAmount
          transaction.update(newAccountRef, { currentBalance: increment(aplicacao) })
        }
      })
      setIsEditDialogOpen(false)
      setEditingTransaction(null)
      toast({ title: "Sucesso", description: "Lançamento atualizado." })
    } catch (error) {
      toast({ title: "Erro", description: "Falha ao atualizar.", variant: "destructive" })
    } finally {
      setIsSubmitting(false)
    }
  }

  const toggleTxExpansion = (txId: string) => {
    setExpandedTxs(prev => ({
      ...prev,
      [txId]: !prev[txId]
    }))
  }

  const filteredTransactions = allTransactions?.filter(t => {
    const matchesSearch = t.description?.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesType = typeFilter === "all" || t.type === typeFilter
    const matchesAccount = accountFilter === "all" || t.accountId === accountFilter
    const matchesCategory = categoryFilter === "all" || t.categoryId === categoryFilter
    const matchesPayment = paymentMethodFilter === "all" || t.paymentMethod === paymentMethodFilter
    const matchesStatus = statusFilter === "all" || t.status === statusFilter
    
    const txDate = t.transactionDate
    const matchesStart = !startDate || txDate >= startDate
    const matchesEnd = !endDate || txDate <= endDate

    const isMainOperation = !t.installmentGroupId || t.installmentNumber === 1
    return matchesSearch && matchesType && matchesAccount && matchesCategory && matchesPayment && matchesStatus && matchesStart && matchesEnd && isMainOperation
  }) || []

  const totalIncome = allTransactions?.filter(t => t.type === 'income' && t.status === 'cleared').reduce((acc, c) => acc + (Number(c.amount) || 0), 0) || 0
  const totalExpense = allTransactions?.filter(t => t.type === 'expense' && t.status === 'cleared').reduce((acc, c) => acc + (Number(c.amount) || 0), 0) || 0
  const totalBalance = accountFilter === "all" ? (accounts?.reduce((acc, c: any) => acc + (Number(c.currentBalance) || 0), 0) || 0) : (Number(accounts?.find(a => a.id === accountFilter)?.currentBalance) || 0)

  const clearFilters = () => {
    setSearchTerm("")
    setTypeFilter("all")
    setAccountFilter("all")
    setCategoryFilter("all")
    setPaymentMethodFilter("all")
    setStatusFilter("all")
    setStartDate("")
    setEndDate("")
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div><h2 className="text-3xl font-bold tracking-tight text-primary">Extrato Geral</h2><p className="text-muted-foreground">Histórico completo.</p></div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={clearFilters} className="text-muted-foreground"><FilterX className="mr-2 size-4" /> Limpar Filtros</Button>
          </div>
        </div>
        <SummaryCardsContainer income={totalIncome} expense={totalExpense} balance={totalBalance} />
      </div>

      <Card className="border-2 shadow-sm overflow-hidden">
        <CardHeader className="bg-muted/30 border-b pb-4">
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5 items-end">
              <div className="space-y-2 sm:col-span-2">
                <Label className="text-xs font-bold uppercase">Busca</Label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                  <Input placeholder="Filtrar descrição..." className="pl-10 h-10 border-2" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-bold uppercase">De</Label>
                <Input type="date" className="h-10 border-2" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-bold uppercase">Até</Label>
                <Input type="date" className="h-10 border-2" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </div>

              <div className="flex items-center gap-2">
                <Button 
                  variant="outline" 
                  className={cn("h-10 border-2 gap-2 flex-1", showAdvancedFilters && "bg-primary text-primary-foreground border-primary hover:bg-primary/90")}
                  onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
                >
                  <SlidersHorizontal className="size-4" />
                  {showAdvancedFilters ? "Filtros" : "Mais Filtros"}
                  {showAdvancedFilters ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                </Button>
              </div>
            </div>

            {showAdvancedFilters && (
              <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 pt-4 border-t border-dashed animate-in slide-in-from-top-2 duration-300">
                <div className="space-y-2">
                  <Label className="text-xs font-bold uppercase">Tipo</Label>
                  <Select value={typeFilter} onValueChange={setTypeFilter}>
                    <SelectTrigger className="h-10 border-2"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos os tipos</SelectItem>
                      <SelectItem value="income">Entradas</SelectItem>
                      <SelectItem value="expense">Saídas</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-bold uppercase">Status</Label>
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="h-10 border-2"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos os status</SelectItem>
                      <SelectItem value="pending">Pendentes</SelectItem>
                      <SelectItem value="cleared">Efetivados</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-bold uppercase">Conta</Label>
                  <Select value={accountFilter} onValueChange={setAccountFilter}>
                    <SelectTrigger className="h-10 border-2"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas as contas</SelectItem>
                      {accounts?.map(acc => <SelectItem key={acc.id} value={acc.id}>{acc.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-bold uppercase">Categoria</Label>
                  <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                    <SelectTrigger className="h-10 border-2"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas categorias</SelectItem>
                      {categories?.map(cat => <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-bold uppercase">Forma</Label>
                  <Select value={paymentMethodFilter} onValueChange={setPaymentMethodFilter}>
                    <SelectTrigger className="h-10 border-2"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas formas</SelectItem>
                      <SelectItem value="DINHEIRO">Dinheiro</SelectItem>
                      <SelectItem value="PIX">PIX</SelectItem>
                      <SelectItem value="CARTÃO">Cartão</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-muted/10">
              <TableRow>
                <TableHead className="pl-6 w-[100px]">Data</TableHead>
                <TableHead>Descrição</TableHead>
                <TableHead>Favorecido</TableHead>
                <TableHead>Forma</TableHead>
                <TableHead>Info. Pag.</TableHead>
                <TableHead>Banco</TableHead>
                <TableHead>Agência</TableHead>
                <TableHead>Nº Conta</TableHead>
                <TableHead>Valor</TableHead>
                <TableHead className="text-right pr-6">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loadingTransactions ? (
                <TableRow><TableCell colSpan={10} className="h-40 text-center"><Loader2 className="size-8 animate-spin mx-auto text-primary" /></TableCell></TableRow>
              ) : filteredTransactions.map((tx: any) => {
                const isPending = tx.status === 'pending'
                const isIncome = tx.type === 'income'
                const isInstallmentTx = tx.totalInstallments > 1
                const account = accounts?.find(a => a.id === tx.accountId)
                const isExpanded = expandedTxs[tx.id]
                const relatedInstallments = isInstallmentTx && tx.installmentGroupId ? allTransactions?.filter(t => t.installmentGroupId === tx.installmentGroupId).sort((a,b) => a.installmentNumber - b.installmentNumber) : []
                const totalGroupAmount = relatedInstallments?.reduce((acc, c) => acc + c.amount, 0) || 0
                const paidCount = relatedInstallments?.filter(t => t.status === 'cleared').length || 0
                const totalCount = relatedInstallments?.length || 0
                const progressValue = totalCount > 0 ? (paidCount / totalCount) * 100 : 0
                const nextInstallment = relatedInstallments?.find(t => t.status === 'pending')

                return (
                  <React.Fragment key={tx.id}>
                    <TableRow className={cn("hover:bg-muted/5", isInstallmentTx && "cursor-pointer")} onClick={() => isInstallmentTx && toggleTxExpansion(tx.id)}>
                      <TableCell className="pl-6 text-muted-foreground text-[11px]">{new Date(tx.transactionDate).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}</TableCell>
                      <TableCell className="font-medium">
                        <div className="flex flex-col">
                          <span className="flex items-center gap-2 text-sm">{isIncome ? <ArrowUpCircle className="size-3 text-emerald-500" /> : <ArrowDownCircle className="size-3 text-rose-500" />}{tx.description}</span>
                          {isInstallmentTx && (
                            <span className="text-[10px] text-primary font-bold flex items-center gap-1 mt-1"><List className="size-3" />({tx.totalInstallments}x){isExpanded ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="text-xs text-muted-foreground font-medium">{tx.recipientName || "-"}</span>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[10px] py-0 h-5">
                          {tx.paymentMethod === 'CARTÃO' ? <CreditCard className="size-2.5 mr-1" /> : (tx.paymentMethod === 'PIX' ? <Hash className="size-2.5 mr-1" /> : <Wallet className="size-2.5 mr-1" />)}
                          {tx.paymentMethod}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <span className="text-[11px] font-mono text-muted-foreground">{tx.paymentDetail || "-"}</span>
                      </TableCell>
                      <TableCell><div className="flex items-center gap-2 text-xs"><Building2 className="size-3 text-muted-foreground" />{account?.bankName || "Dinheiro"}</div></TableCell>
                      <TableCell><span className="text-[11px] font-mono text-muted-foreground">{account?.agency || "-"}</span></TableCell>
                      <TableCell><span className="text-[11px] font-mono text-muted-foreground">{account?.accountNumber || "-"}</span></TableCell>
                      <TableCell className={cn("font-bold text-sm", isIncome ? 'text-emerald-600' : 'text-rose-600')}>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(tx.amount)}</TableCell>
                      <TableCell className="text-right pr-6" onClick={(e) => e.stopPropagation()}>
                        <div className="flex justify-end gap-2">
                          {isPending ? <Badge variant="outline" className="border-rose-600 text-rose-600 text-[10px]">Pendente</Badge> : <Badge className="bg-emerald-500 text-[10px]">Efetivado</Badge>}
                        </div>
                      </TableCell>
                    </TableRow>
                    {isExpanded && tx.installmentGroupId && (
                      <TableRow className="bg-muted/10">
                        <TableCell colSpan={10} className="p-0 border-b">
                          <div className="p-8 space-y-8 animate-in slide-in-from-top-2 duration-300">
                            <div className="grid grid-cols-2 md:grid-cols-5 gap-6">
                              <div className="space-y-1"><p className="text-[10px] font-bold text-muted-foreground uppercase flex items-center gap-1"><Wallet className="size-3" /> Principal</p><p className="text-lg font-bold">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(tx.amount)}</p></div>
                              <div className="space-y-1"><p className="text-[10px] font-bold text-muted-foreground uppercase flex items-center gap-1"><TrendingUp className="size-3" /> Total</p><p className="text-lg font-bold">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(totalGroupAmount)}</p></div>
                              <div className="space-y-2 col-span-2">
                                <div className="flex justify-between items-end"><p className="text-xs font-bold text-primary">Progresso</p><p className="text-xs font-medium text-muted-foreground">{paidCount}/{totalCount} pagas</p></div>
                                <Progress value={progressValue} className="h-2 bg-muted border" />
                              </div>
                            </div>
                            <div className="border rounded-xl bg-background shadow-inner overflow-hidden">
                              <Table>
                                <TableHeader className="bg-muted/20">
                                  <TableRow className="hover:bg-transparent border-0"><TableHead className="w-12 text-center text-[10px] font-bold uppercase">#</TableHead><TableHead className="text-[10px] font-bold uppercase">Venc.</TableHead><TableHead className="text-[10px] font-bold uppercase">Valor</TableHead><TableHead className="text-[10px] font-bold uppercase">Status</TableHead></TableRow>
                                </TableHeader>
                                <TableBody>
                                  {relatedInstallments.map((inst: any) => (
                                    <TableRow key={inst.id} className="hover:bg-muted/5">
                                      <TableCell className="text-center font-bold text-muted-foreground">{inst.installmentNumber}</TableCell>
                                      <TableCell className="font-mono text-xs">{new Date(inst.transactionDate).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}</TableCell>
                                      <TableCell className="font-bold">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(inst.amount)}</TableCell>
                                      <TableCell>{inst.status === 'cleared' ? <Badge className="bg-emerald-500">OK</Badge> : <Badge variant="secondary">Pendente</Badge>}</TableCell>
                                    </TableRow>
                                  ))}
                                </TableBody>
                              </Table>
                            </div>
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </React.Fragment>
                )
              })}
            </TableBody>
          </Table>
          {filteredTransactions.length === 0 && !loadingTransactions && (
            <div className="py-20 text-center text-muted-foreground">
              <Clock className="size-10 mx-auto mb-3 opacity-20" />
              <p>Nenhuma transação encontrada com os filtros aplicados.</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

export default function TransactionsPage() {
  return (
    <Suspense fallback={<div className="flex h-screen w-full items-center justify-center"><Loader2 className="size-10 animate-spin text-primary" /></div>}>
      <TransactionsContent />
    </Suspense>
  )
}
