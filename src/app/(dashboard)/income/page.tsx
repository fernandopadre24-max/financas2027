
"use client"

import React, { useState } from "react"
import { SummaryCardsContainer } from "@/components/dashboard/summary-cards"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Plus, Search, Trash2, Edit2, Loader2, FilterX, CheckCircle2, ArrowUpCircle, Clock, Check, Landmark, Building2, Hash, List, ChevronDown, ChevronRight, Wallet, TrendingUp, Calendar, Percent, User, CreditCard, SlidersHorizontal, ChevronUp } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Checkbox } from "@/components/ui/checkbox"
import { useFirestore, useCollection, useUser, useMemoFirebase } from "@/firebase"
import { collection, addDoc, query, orderBy, doc, runTransaction, increment, getDoc, getDocs, where } from "firebase/firestore"
import { useToast } from "@/hooks/use-toast"
import { addMonths, format, parseISO } from "date-fns"
import { Progress } from "@/components/ui/progress"
import { cn } from "@/lib/utils"
import { errorEmitter } from "@/firebase/error-emitter"
import { FirestorePermissionError } from "@/firebase/errors"

export default function IncomePage() {
  const db = useFirestore()
  const { user } = useUser()
  const { toast } = useToast()
  
  // Filtros
  const [searchTerm, setSearchTerm] = useState("")
  const [accountFilter, setAccountFilter] = useState("all")
  const [categoryFilter, setCategoryFilter] = useState("all")
  const [paymentMethodFilter, setPaymentMethodFilter] = useState("all")
  const [statusFilter, setStatusFilter] = useState("all")
  const [startDate, setStartDate] = useState("")
  const [endDate, setEndDate] = useState("")
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false)
  
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [autoClear, setAutoClear] = useState(false)
  const [isInstallment, setIsInstallment] = useState(false)
  const [editingTransaction, setEditingTransaction] = useState<any>(null)
  const [expandedTxs, setExpandedTxs] = useState<Record<string, boolean>>({})
  const [paymentMethod, setPaymentMethod] = useState<string>("DINHEIRO")

  const transactionsCollection = useMemoFirebase(() => {
    if (!db || !user) return null
    return collection(db, "users", user.uid, "transactions")
  }, [db, user])

  const transactionsQuery = useMemoFirebase(() => {
    if (!transactionsCollection) return null
    return query(transactionsCollection, orderBy("transactionDate", "desc"))
  }, [transactionsCollection])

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

  const { data: allCategories } = useCollection(categoriesQuery)

  const incomeCategories = allCategories?.filter(c => c.type === 'income') || []

  async function handleAddIncome(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!db || !user || !transactionsCollection) return

    setIsSubmitting(true)
    const formData = new FormData(event.currentTarget)
    const totalAmount = parseFloat(formData.get("amount") as string || "0")
    const interestRate = formData.get("interestRate") ? Number(formData.get("interestRate")) : null
    const accountId = formData.get("accountId") as string
    const startDateStr = formData.get("date") as string
    const installmentsCount = isInstallment ? parseInt(formData.get("installments") as string || "1") : 1
    
    const installmentValue = installmentsCount > 0 ? (totalAmount / installmentsCount) : totalAmount
    const startDateVal = parseISO(startDateStr)
    const groupId = installmentsCount > 1 ? doc(transactionsCollection).id : null

    runTransaction(db, async (transaction) => {
      const isSingleEntry = installmentsCount === 1
      for (let i = 0; i < installmentsCount; i++) {
        const currentDate = addMonths(startDateVal, i)
        const txRef = doc(transactionsCollection)
        transaction.set(txRef, {
          description: formData.get("description") as string,
          amount: Number(installmentValue.toFixed(2)),
          interestRate: interestRate,
          transactionDate: format(currentDate, "yyyy-MM-dd"),
          type: "income",
          accountId: accountId,
          categoryId: formData.get("categoryId") as string,
          paymentMethod: formData.get("paymentMethod") as string || "DINHEIRO",
          paymentDetail: formData.get("paymentDetail") as string || "",
          recipientName: formData.get("recipientName") as string || "",
          status: (isSingleEntry && autoClear) ? "cleared" : "pending",
          installmentNumber: i + 1,
          totalInstallments: installmentsCount,
          installmentGroupId: groupId,
          userId: user.uid,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        })
        if (isSingleEntry && autoClear) {
          const accountRef = doc(db, "users", user.uid, "accounts", accountId)
          transaction.update(accountRef, { currentBalance: increment(totalAmount), updatedAt: new Date().toISOString() })
        }
      }
    })
    .then(() => {
      setIsDialogOpen(false)
      setIsInstallment(false)
      setPaymentMethod("DINHEIRO")
      toast({ title: "Sucesso", description: installmentsCount > 1 ? "Receitas parceladas geradas." : "Receita registrada." })
    })
    .catch((error) => {
      toast({ title: "Erro", description: "Falha ao salvar receita.", variant: "destructive" })
    })
    .finally(() => {
      setIsSubmitting(false)
      setAutoClear(false)
    })
  }

  async function handleUpdateIncome(event: React.FormEvent<HTMLFormElement>) {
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
    const newPaymentMethod = formData.get("paymentMethod") as string
    const newPaymentDetail = formData.get("paymentDetail") as string
    const newRecipientName = formData.get("recipientName") as string

    runTransaction(db, async (transaction) => {
      const txRef = doc(db, "users", user.uid, "transactions", editingTransaction.id)
      const oldTxSnap = await transaction.get(txRef)
      if (!oldTxSnap.exists()) return
      const oldData = oldTxSnap.data() as any
      if (oldData.status === 'cleared') {
        const oldAccountRef = doc(db, "users", user.uid, "accounts", oldData.accountId)
        transaction.update(oldAccountRef, { currentBalance: increment(-oldData.amount) })
      }
      transaction.update(txRef, {
        description: newDescription,
        amount: newAmount,
        interestRate: newInterestRate,
        accountId: newAccountId,
        categoryId: newCategoryId,
        transactionDate: newDate,
        paymentMethod: newPaymentMethod,
        paymentDetail: newPaymentDetail,
        recipientName: newRecipientName,
        updatedAt: new Date().toISOString()
      })
      if (oldData.status === 'cleared') {
        const newAccountRef = doc(db, "users", user.uid, "accounts", newAccountId)
        transaction.update(newAccountRef, { currentBalance: increment(newAmount) })
      }
    })
    .then(() => {
      setIsEditDialogOpen(false)
      setEditingTransaction(null)
      toast({ title: "Sucesso", description: "Receita atualizada." })
    })
    .catch((error) => {
      toast({ title: "Erro", description: "Falha ao atualizar.", variant: "destructive" })
    })
    .finally(() => {
      setIsSubmitting(false)
    })
  }

  async function handleClearIncome(tx: any) {
    if (!db || !user) return
    runTransaction(db, async (transaction) => {
      const txRef = doc(db, "users", user.uid, "transactions", tx.id)
      const accountRef = doc(db, "users", user.uid, "accounts", tx.accountId)
      transaction.update(txRef, { status: "cleared", updatedAt: new Date().toISOString() })
      transaction.update(accountRef, { currentBalance: increment(tx.amount), updatedAt: new Date().toISOString() })
    })
    .then(() => {
      toast({ title: "Confirmado", description: "Receita recebida!" })
    })
    .catch((error) => {
      toast({ title: "Erro", description: "Falha ao conciliar.", variant: "destructive" })
    })
  }

  async function handleDelete(id: string, deleteGroup: boolean = false) {
    if (!db || !user) return
    
    try {
      const txRef = doc(db, "users", user.uid, "transactions", id)
      const txSnap = await getDoc(txRef)
      if (!txSnap.exists()) return
      const txData = txSnap.data() as any

      const isGroup = !!txData.installmentGroupId && deleteGroup
      const confirmMsg = isGroup 
        ? "Deseja excluir TODAS as parcelas deste grupo? O saldo das que já foram recebidas será estornado."
        : "Tem certeza que deseja excluir esta receita? O saldo será estornado se o valor já tiver sido recebido."

      if (!window.confirm(confirmMsg)) return

      let docsToDelete = [txSnap]
      if (isGroup) {
        const q = query(collection(db, "users", user.uid, "transactions"), where("installmentGroupId", "==", txData.installmentGroupId))
        const groupSnap = await getDocs(q)
        docsToDelete = groupSnap.docs
      }

      runTransaction(db, async (transaction) => {
        for (const d of docsToDelete) {
          const dData = d.data() as any
          if (dData.status === "cleared") {
            const accountRef = doc(db, "users", user.uid, "accounts", dData.accountId)
            transaction.update(accountRef, { currentBalance: increment(-Number(dData.amount)), updatedAt: new Date().toISOString() })
          }
          transaction.delete(d.ref)
        }
      })
      .then(() => {
        toast({ title: "Sucesso", description: isGroup ? "Receitas removidas." : "Receita removida." })
      })
      .catch((error) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: txRef.path,
          operation: 'delete',
        }))
      })
    } catch (error) {
      toast({ title: "Erro", description: "Não foi possível excluir.", variant: "destructive" })
    }
  }

  const toggleTxExpansion = (txId: string) => {
    setExpandedTxs(prev => ({
      ...prev,
      [txId]: !prev[txId]
    }))
  }

  const filteredIncomes = allTransactions?.filter(i => {
    if (i.type !== 'income') return false
    const matchesSearch = i.description?.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesAccount = accountFilter === "all" || i.accountId === accountFilter
    const matchesCategory = categoryFilter === "all" || i.categoryId === categoryFilter
    const matchesPaymentMethod = paymentMethodFilter === "all" || i.paymentMethod === paymentMethodFilter
    const matchesStatus = statusFilter === "all" || i.status === statusFilter
    
    const txDate = i.transactionDate
    const matchesStart = !startDate || txDate >= startDate
    const matchesEnd = !endDate || txDate <= endDate

    const isMainOperation = !i.installmentGroupId || i.installmentNumber === 1
    return matchesSearch && matchesAccount && matchesCategory && matchesPaymentMethod && matchesStatus && matchesStart && matchesEnd && isMainOperation
  }) || []

  const totalIncome = allTransactions?.filter(i => i.type === 'income' && i.status === 'cleared').reduce((acc, curr: any) => acc + (curr.amount || 0), 0) || 0

  const clearFilters = () => {
    setSearchTerm("")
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
          <div>
            <h2 className="text-3xl font-bold tracking-tight font-headline text-emerald-600 dark:text-emerald-400">Receitas</h2>
            <p className="text-muted-foreground">Monitore suas entradas e receitas previstas.</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={clearFilters} className="text-muted-foreground">
              <FilterX className="mr-2 size-4" /> Limpar Filtros
            </Button>
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <Button size="lg" className="shadow-lg shadow-emerald-500/20 bg-emerald-600 hover:bg-emerald-700 text-white"><Plus className="mr-2 size-5" /> Nova Receita</Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-[550px]">
                <form onSubmit={handleAddIncome}>
                  <DialogHeader>
                    <DialogTitle>Nova Receita</DialogTitle>
                    <DialogDescription>Registre uma nova entrada de capital.</DialogDescription>
                  </DialogHeader>
                  <div className="grid gap-4 py-4">
                    <div className="grid gap-2"><Label>Descrição</Label><Input name="description" required /></div>
                    <div className="grid grid-cols-3 gap-4">
                      <div className="grid gap-2"><Label>Valor (R$)</Label><Input name="amount" type="number" step="0.01" required /></div>
                      <div className="grid gap-2"><Label>Juros (%)</Label><Input name="interestRate" type="number" step="0.01" /></div>
                      <div className="grid gap-2"><Label>Data</Label><Input name="date" type="date" defaultValue={new Date().toISOString().split('T')[0]} required /></div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="grid gap-2">
                        <Label>Método de Recebimento</Label>
                        <Select name="paymentMethod" value={paymentMethod} onValueChange={setPaymentMethod}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="DINHEIRO">Dinheiro</SelectItem>
                            <SelectItem value="PIX">PIX</SelectItem>
                            <SelectItem value="CARTÃO">Cartão</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      {(paymentMethod === "PIX" || paymentMethod === "CARTÃO") && (
                        <div className="grid gap-2">
                          <Label>{paymentMethod === "PIX" ? "Chave PIX" : "Número do Cartão"}</Label>
                          <Input name="paymentDetail" placeholder={paymentMethod === "PIX" ? "Origem..." : "Final..."} />
                        </div>
                      )}
                    </div>

                    <div className="grid gap-2">
                      <Label>Nome do Pagador / Origem</Label>
                      <div className="relative">
                        <User className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                        <Input name="recipientName" className="pl-10" placeholder="Opcional" />
                      </div>
                    </div>

                    <div className="flex items-center space-x-2 bg-emerald-50 dark:bg-emerald-950/20 p-3 rounded-lg border border-emerald-100 dark:border-emerald-900/50">
                      <Checkbox id="autoClear" checked={autoClear} onCheckedChange={(v) => setAutoClear(v as boolean)} />
                      <Label htmlFor="autoClear" className="flex-1 cursor-pointer font-bold text-emerald-700 dark:text-emerald-300">Já recebi este valor?</Label>
                    </div>
                    <div className="flex items-center space-x-2 bg-muted/50 p-3 rounded-lg border">
                      <Checkbox id="isInstallmentIncome" checked={isInstallment} onCheckedChange={(v) => setIsInstallment(v as boolean)} />
                      <Label htmlFor="isInstallmentIncome" className="flex-1 cursor-pointer font-bold text-sm text-emerald-700">Parcelar esta receita?</Label>
                      {isInstallment && (
                        <div className="flex items-center gap-2"><Input name="installments" type="number" min="2" max="60" defaultValue="2" className="w-16 h-8 text-center" /></div>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="grid gap-2"><Label>Categoria</Label><Select name="categoryId" required><SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger><SelectContent>{incomeCategories.map((cat: any) => (<SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>))}</SelectContent></Select></div>
                      <div className="grid gap-2"><Label>Banco/Conta</Label><Select name="accountId" required><SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger><SelectContent>{accounts?.map((acc: any) => (<SelectItem key={acc.id} value={acc.id}>{acc.name}</SelectItem>))}</SelectContent></Select></div>
                    </div>
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>Cancelar</Button>
                    <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white" disabled={isSubmitting}>{isSubmitting && <Loader2 className="mr-2 size-4 animate-spin" />}Salvar</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </div>
        <SummaryCardsContainer income={totalIncome} expense={0} balance={totalIncome} />
      </div>

      <Card className="border-2 shadow-sm overflow-hidden">
        <CardHeader className="bg-muted/30 border-b pb-4">
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5 items-end">
              <div className="space-y-2 sm:col-span-2">
                <Label className="text-xs font-bold uppercase">Busca</Label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                  <Input placeholder="Descrição..." className="pl-10 h-10 border-2" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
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
              <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 pt-4 border-t border-dashed animate-in slide-in-from-top-2 duration-300">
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
                      {incomeCategories?.map(cat => <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>)}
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
                <TableHead className="pl-6">Data</TableHead>
                <TableHead>Descrição</TableHead>
                <TableHead>Pagador</TableHead>
                <TableHead>Forma</TableHead>
                <TableHead>Info. Pag.</TableHead>
                <TableHead>Banco</TableHead>
                <TableHead>Agência</TableHead>
                <TableHead>Nº Conta</TableHead>
                <TableHead>Valor</TableHead>
                <TableHead className="text-right pr-6">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loadingTransactions ? (
                <TableRow><TableCell colSpan={10} className="h-32 text-center"><Loader2 className="size-6 animate-spin mx-auto text-primary" /></TableCell></TableRow>
              ) : filteredIncomes.length > 0 ? (
                filteredIncomes.map((i: any) => {
                  const account = accounts?.find(a => a.id === i.accountId)
                  const isPending = i.status === 'pending'
                  const isInstallmentTx = i.totalInstallments > 1
                  const isExpanded = expandedTxs[i.id]
                  const relatedInstallments = isInstallmentTx && i.installmentGroupId ? allTransactions?.filter(t => t.installmentGroupId === i.installmentGroupId).sort((a,b) => a.installmentNumber - b.installmentNumber) : []
                  const totalGroupAmount = relatedInstallments?.reduce((acc, c) => acc + c.amount, 0) || 0
                  const paidCount = relatedInstallments?.filter(t => t.status === 'cleared').length || 0
                  const totalCount = relatedInstallments?.length || 0
                  const progressValue = totalCount > 0 ? (paidCount / totalCount) * 100 : 0
                  const nextInstallment = relatedInstallments?.find(t => t.status === 'pending')

                  return (
                    <React.Fragment key={i.id}>
                      <TableRow className={cn("hover:bg-muted/5", isInstallmentTx && "cursor-pointer")} onClick={() => isInstallmentTx && toggleTxExpansion(i.id)}>
                        <TableCell className="pl-6 text-muted-foreground text-[11px]">{new Date(i.transactionDate).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}</TableCell>
                        <TableCell className="font-medium">
                          <div className="flex flex-col">
                            <span className="flex items-center gap-2 text-sm"><ArrowUpCircle className="size-3 text-emerald-500" />{i.description}</span>
                            {isInstallmentTx && (
                              <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-1 mt-1">
                                <List className="size-3" />({i.totalInstallments}x)
                                {isExpanded ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="text-xs text-muted-foreground font-medium">{i.recipientName || "-"}</span>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px] py-0 h-5">
                            {i.paymentMethod === 'CARTÃO' ? <CreditCard className="size-2.5 mr-1" /> : (i.paymentMethod === 'PIX' ? <Hash className="size-2.5 mr-1" /> : <Wallet className="size-2.5 mr-1" />)}
                            {i.paymentMethod}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <span className="text-[11px] font-mono text-muted-foreground">{i.paymentDetail || "-"}</span>
                        </TableCell>
                        <TableCell><div className="flex items-center gap-2 text-xs"><Building2 className="size-3 text-muted-foreground" />{account?.bankName || "Dinheiro"}</div></TableCell>
                        <TableCell><span className="text-[11px] font-mono text-muted-foreground">{account?.agency || "-"}</span></TableCell>
                        <TableCell><span className="text-[11px] font-mono text-muted-foreground">{account?.accountNumber || "-"}</span></TableCell>
                        <TableCell className="text-emerald-600 font-bold text-sm">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(i.amount)}</TableCell>
                        <TableCell className="text-right pr-6" onClick={(e) => e.stopPropagation()}>
                          <div className="flex justify-end gap-2">
                            {isPending ? (
                              <Button size="sm" variant="outline" className="h-7 px-2 border-sky-400 text-sky-500 hover:bg-sky-50 text-[10px]" onClick={() => handleClearIncome(i)}>{isInstallmentTx ? <><Clock className="size-3 mr-1" /> A Receber</> : <Check className="size-3" />}</Button>
                            ) : (
                              <Badge variant="outline" className="h-7 border-emerald-500 text-emerald-600 bg-emerald-50 text-[10px]"><CheckCircle2 className="size-3 mr-1" /> Recebido</Badge>
                            )}
                            <Button variant="ghost" size="icon" className="size-7 text-primary" onClick={() => { setEditingTransaction(i); setPaymentMethod(i.paymentMethod || "DINHEIRO"); setIsEditDialogOpen(true); }}><Edit2 className="size-3" /></Button>
                            <Button variant="ghost" size="icon" className="size-7 text-rose-600" onClick={() => handleDelete(i.id, true)}><Trash2 className="size-3" /></Button>
                          </div>
                        </TableCell>
                      </TableRow>
                      {isExpanded && i.installmentGroupId && (
                        <TableRow className="bg-muted/10">
                          <TableCell colSpan={10} className="p-0 border-b">
                            <div className="p-8 space-y-8 animate-in slide-in-from-top-2 duration-300">
                              <div className="grid grid-cols-2 md:grid-cols-5 gap-6">
                                <div className="space-y-1"><p className="text-[10px] font-bold text-muted-foreground uppercase flex items-center gap-1"><Wallet className="size-3" /> Principal</p><p className="text-lg font-bold">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(i.amount)}</p></div>
                                <div className="space-y-1"><p className="text-[10px] font-bold text-muted-foreground uppercase flex items-center gap-1"><TrendingUp className="size-3" /> Total do Grupo</p><p className="text-lg font-bold">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(totalGroupAmount)}</p></div>
                                <div className="space-y-1"><p className="text-[10px] font-bold text-muted-foreground uppercase flex items-center gap-1"><Percent className="size-3" /> Juros</p><p className="text-lg font-bold">{i.interestRate ? `${i.interestRate}%` : '-'}</p></div>
                                <div className="space-y-1"><p className="text-[10px] font-bold text-muted-foreground uppercase flex items-center gap-1"><Building2 className="size-3" /> Conta</p><p className="text-lg font-bold text-emerald-600 uppercase">{account?.name || "Dinheiro"}</p></div>
                                <div className="space-y-1"><p className="text-[10px] font-bold text-muted-foreground uppercase flex items-center gap-1"><Calendar className="size-3" /> Próx. Recebimento</p><p className="text-lg font-bold">{nextInstallment ? new Date(nextInstallment.transactionDate).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : 'Concluído'}</p></div>
                              </div>

                              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-emerald-50/30 p-4 rounded-lg border border-dashed border-emerald-200">
                                <div className="space-y-1">
                                  <p className="text-[10px] font-bold text-muted-foreground uppercase">Método de Recebimento</p>
                                  <p className="text-sm font-semibold text-emerald-700">{i.paymentMethod} {i.paymentDetail ? `(${i.paymentDetail})` : ''}</p>
                                </div>
                                <div className="space-y-1">
                                  <p className="text-[10px] font-bold text-muted-foreground uppercase">Pagador / Origem</p>
                                  <p className="text-sm font-semibold text-emerald-700">{i.recipientName || "Não informado"}</p>
                                </div>
                              </div>

                              <div className="space-y-2">
                                <div className="flex justify-between items-end"><p className="text-xs font-bold text-emerald-600">Progresso</p><p className="text-xs font-medium text-muted-foreground">{paidCount}/{totalCount} parcelas</p></div>
                                <Progress value={progressValue} className="h-2 bg-muted border" />
                              </div>
                              <div className="border rounded-xl bg-background shadow-inner overflow-hidden">
                                <Table>
                                  <TableHeader className="bg-muted/20">
                                    <TableRow className="hover:bg-transparent border-0"><TableHead className="w-12 text-center text-[10px] font-bold uppercase">#</TableHead><TableHead className="text-[10px] font-bold uppercase">Venc.</TableHead><TableHead className="text-[10px] font-bold uppercase">Valor</TableHead><TableHead className="text-[10px] font-bold uppercase">Status</TableHead><TableHead className="text-right pr-6 text-[10px] font-bold uppercase">Ações</TableHead></TableRow>
                                  </TableHeader>
                                  <TableBody>
                                    {relatedInstallments.map((inst: any) => (
                                      <TableRow key={inst.id} className="hover:bg-muted/5">
                                        <TableCell className="text-center font-bold text-muted-foreground">{inst.installmentNumber}</TableCell>
                                        <TableCell className="font-mono text-xs">{new Date(inst.transactionDate).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}</TableCell>
                                        <TableCell className="font-bold text-emerald-600">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(inst.amount)}</TableCell>
                                        <TableCell>{inst.status === 'cleared' ? <Badge className="bg-emerald-500">Recebido</Badge> : <Badge variant="secondary" className="text-sky-600">Pendente</Badge>}</TableCell>
                                        <TableCell className="text-right pr-6">
                                          <div className="flex justify-end gap-2">
                                            {inst.status !== 'cleared' && <Button size="sm" variant="ghost" className="h-8 text-[10px] font-bold text-emerald-600 uppercase" onClick={() => handleClearIncome(inst)}>Receber</Button>}
                                            <Button variant="ghost" size="icon" className="size-7 text-rose-600" onClick={() => handleDelete(inst.id, false)}>
                                              <Trash2 className="size-3" />
                                            </Button>
                                          </div>
                                        </TableCell>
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
                })
              ) : (
                <TableRow><TableCell colSpan={10} className="h-32 text-center text-muted-foreground">Nenhuma receita encontrada.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="sm:max-w-[550px]">
          {editingTransaction ? (
            <form onSubmit={handleUpdateIncome}>
              <DialogHeader>
                <DialogTitle>Editar Receita</DialogTitle>
                <DialogDescription>Altere os dados da receita.</DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2"><Label>Descrição</Label><Input name="description" defaultValue={editingTransaction.description} required /></div>
                <div className="grid grid-cols-3 gap-4">
                  <div className="grid gap-2"><Label>Valor (R$)</Label><Input name="amount" type="number" step="0.01" defaultValue={editingTransaction.amount} required /></div>
                  <div className="grid gap-2"><Label>Taxa Juros (%)</Label><Input name="interestRate" type="number" step="0.01" defaultValue={editingTransaction.interestRate} /></div>
                  <div className="grid gap-2"><Label>Data</Label><Input name="date" type="date" defaultValue={editingTransaction.transactionDate} required /></div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label>Método de Recebimento</Label>
                    <Select name="paymentMethod" defaultValue={editingTransaction.paymentMethod || "DINHEIRO"} onValueChange={setPaymentMethod}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="DINHEIRO">Dinheiro</SelectItem>
                        <SelectItem value="PIX">PIX</SelectItem>
                        <SelectItem value="CARTÃO">Cartão</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {(paymentMethod === "PIX" || paymentMethod === "CARTÃO") && (
                    <div className="grid gap-2">
                      <Label>{paymentMethod === "PIX" ? "Chave PIX" : "Número do Cartão"}</Label>
                      <Input name="paymentDetail" defaultValue={editingTransaction.paymentDetail} placeholder={paymentMethod === "PIX" ? "Origem..." : "Final..."} />
                    </div>
                  )}
                </div>

                <div className="grid gap-2">
                  <Label>Nome do Pagador / Origem</Label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                    <Input name="recipientName" className="pl-10" defaultValue={editingTransaction.recipientName} placeholder="Opcional" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2"><Label>Conta</Label><Select name="accountId" defaultValue={editingTransaction.accountId} required><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{accounts?.map(acc => <SelectItem key={acc.id} value={acc.id}>{acc.name}</SelectItem>)}</SelectContent></Select></div>
                  <div className="grid gap-2"><Label>Categoria</Label><Select name="categoryId" defaultValue={editingTransaction.categoryId} required><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{incomeCategories.map(cat => <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>)}</SelectContent></Select></div>
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsEditDialogOpen(false)}>Cancelar</Button>
                <Button type="submit" disabled={isSubmitting}>Salvar Alterações</Button>
              </DialogFooter>
            </form>
          ) : (
            <div className="h-40 flex items-center justify-center"><Loader2 className="size-8 animate-spin text-primary" /></div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
