
"use client"

import { useState } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Plus, Tags, Edit2, Trash2, Utensils, Car, Coffee, Home, Briefcase, Heart, Loader2, ArrowUpCircle, ArrowDownCircle } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useFirestore, useCollection, useUser, useMemoFirebase } from "@/firebase"
import { collection, addDoc, query, orderBy, deleteDoc, doc, updateDoc } from "firebase/firestore"
import { errorEmitter } from "@/firebase/error-emitter"
import { FirestorePermissionError } from "@/firebase/errors"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

const ICON_MAP: Record<string, any> = {
  Utensils, Car, Coffee, Home, Briefcase, Heart, Tags
}

export default function CategoriesPage() {
  const db = useFirestore()
  const { user } = useUser()
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [defaultType, setDefaultType] = useState<"income" | "expense">("expense")
  const [editingCategory, setEditingCategory] = useState<any>(null)

  const categoriesCollection = useMemoFirebase(() => {
    if (!db || !user) return null
    return collection(db, "users", user.uid, "categories")
  }, [db, user])

  const categoriesQuery = useMemoFirebase(() => {
    if (!categoriesCollection) return null
    return query(categoriesCollection, orderBy("name"))
  }, [categoriesCollection])

  const { data: categories, isLoading: loadingCategories } = useCollection(categoriesQuery)

  const incomeCategories = categories?.filter(c => c.type === 'income') || []
  const expenseCategories = categories?.filter(c => c.type === 'expense') || []

  async function handleAddCategory(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!db || !user || !categoriesCollection) return

    setLoading(true)
    const formData = new FormData(event.currentTarget)
    
    const newCategory = {
      name: formData.get("name") as string,
      type: formData.get("type") as string,
      iconName: "Tags",
      isSystemDefault: false,
      userId: user.uid,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }

    addDoc(categoriesCollection, newCategory)
      .then(() => {
        setIsDialogOpen(false)
      })
      .catch(async (error) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: categoriesCollection.path,
          operation: 'create',
          requestResourceData: newCategory,
        }))
      })
      .finally(() => {
        setLoading(false)
      })
  }

  async function handleUpdateCategory(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!db || !user || !editingCategory) return

    setLoading(true)
    const formData = new FormData(event.currentTarget)
    const catRef = doc(db, "users", user.uid, "categories", editingCategory.id)
    
    const updatedData = {
      name: formData.get("name") as string,
      type: formData.get("type") as string,
      updatedAt: new Date().toISOString()
    }

    updateDoc(catRef, updatedData)
      .then(() => {
        setIsEditDialogOpen(false)
        setEditingCategory(null)
      })
      .catch(async (error) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: catRef.path,
          operation: 'update',
          requestResourceData: updatedData,
        }))
      })
      .finally(() => {
        setLoading(false)
      })
  }

  async function handleDeleteCategory(id: string) {
    if (!db || !user) return
    if (!window.confirm("Tem certeza que deseja excluir esta categoria?")) return

    const categoryDoc = doc(db, "users", user.uid, "categories", id)
    deleteDoc(categoryDoc).catch(async () => {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: categoryDoc.path,
        operation: 'delete',
      }))
    })
  }

  const renderCategoryList = (list: any[]) => (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 mt-6">
      {list.map((cat: any) => {
        const Icon = ICON_MAP[cat.iconName] || Tags
        return (
          <Card key={cat.id} className="border-2 hover:shadow-md transition-all group">
            <CardContent className="p-6">
              <div className="flex items-start justify-between">
                <div className={`p-3 rounded-xl shadow-inner ${cat.type === 'income' ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40' : 'bg-rose-100 text-rose-600 dark:bg-rose-950/40'}`}>
                  <Icon className="size-6" />
                </div>
                <div className="flex gap-1">
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    className="size-8 text-primary"
                    onClick={() => { setEditingCategory(cat); setIsEditDialogOpen(true); }}
                  >
                    <Edit2 className="size-4" />
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    className="size-8 text-rose-600"
                    onClick={() => handleDeleteCategory(cat.id)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
              <div className="mt-4 space-y-1">
                <h3 className="font-bold text-lg">{cat.name}</h3>
                <div className="flex items-center justify-between">
                  <Badge variant={cat.type === "income" ? "default" : "secondary"} className={cat.type === "income" ? "bg-emerald-500 hover:bg-emerald-600" : ""}>
                    {cat.type === "income" ? "Entrada" : "Saída"}
                  </Badge>
                </div>
              </div>
            </CardContent>
          </Card>
        )
      })}
      
      <Button 
        variant="outline" 
        onClick={() => {
          setIsDialogOpen(true)
        }}
        className="h-[148px] border-2 border-dashed flex flex-col gap-2 hover:bg-primary/5 hover:border-primary/50 transition-all"
      >
        <Plus className="size-6 text-muted-foreground" />
        <span className="font-semibold text-muted-foreground">Nova Categoria</span>
      </Button>
    </div>
  )

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight font-headline">Categorias</h2>
          <p className="text-muted-foreground">Gerencie suas categorias de forma independente para receitas e despesas.</p>
        </div>
        
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button className="h-11 shadow-lg shadow-primary/20 bg-primary">
              <Plus className="mr-2 size-5" /> Criar Categoria
            </Button>
          </DialogTrigger>
          <DialogContent>
            <form onSubmit={handleAddCategory}>
              <DialogHeader>
                <DialogTitle>Adicionar Categoria</DialogTitle>
                <DialogDescription>Crie uma categoria para classificar seus gastos ou ganhos.</DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <Label htmlFor="name">Nome da Categoria</Label>
                  <Input id="name" name="name" placeholder="Ex: Mercado, Freelance, Aluguel" required />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="type">Tipo</Label>
                  <Select name="type" defaultValue={defaultType}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o tipo" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="income">Entrada (Receber)</SelectItem>
                      <SelectItem value="expense">Saída (Pagar)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>Cancelar</Button>
                <Button type="submit" disabled={loading}>
                  {loading && <Loader2 className="mr-2 size-4 animate-spin" />}
                  Salvar
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {loadingCategories ? (
        <div className="flex justify-center py-20">
          <Loader2 className="size-10 animate-spin text-primary" />
        </div>
      ) : (
        <Tabs defaultValue="expense" className="w-full" onValueChange={(val) => setDefaultType(val as any)}>
          <div className="flex items-center justify-between border-b pb-4">
            <TabsList className="bg-muted/50">
              <TabsTrigger value="expense" className="gap-2 data-[state=active]:bg-background data-[state=active]:shadow-sm">
                <ArrowDownCircle className="size-4 text-rose-500" /> Saídas (Pagar)
              </TabsTrigger>
              <TabsTrigger value="income" className="gap-2 data-[state=active]:bg-background data-[state=active]:shadow-sm">
                <ArrowUpCircle className="size-4 text-emerald-500" /> Entradas (Receber)
              </TabsTrigger>
            </TabsList>
            <div className="text-sm text-muted-foreground hidden sm:block">
              Total de {categories?.length || 0} categorias
            </div>
          </div>
          
          <TabsContent value="expense" className="mt-0 border-none p-0 focus-visible:ring-0">
            {renderCategoryList(expenseCategories)}
            {expenseCategories.length === 0 && (
              <div className="text-center py-12 bg-muted/20 rounded-xl border-2 border-dashed mt-6">
                <p className="text-muted-foreground">Nenhuma categoria de saída cadastrada.</p>
              </div>
            )}
          </TabsContent>
          
          <TabsContent value="income" className="mt-0 border-none p-0 focus-visible:ring-0">
            {renderCategoryList(incomeCategories)}
            {incomeCategories.length === 0 && (
              <div className="text-center py-12 bg-muted/20 rounded-xl border-2 border-dashed mt-6">
                <p className="text-muted-foreground">Nenhuma categoria de entrada cadastrada.</p>
              </div>
            )}
          </TabsContent>
        </Tabs>
      )}

      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent>
          {editingCategory ? (
            <form onSubmit={handleUpdateCategory}>
              <DialogHeader>
                <DialogTitle>Editar Categoria</DialogTitle>
                <DialogDescription>Atualize os dados da categoria.</DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <Label>Nome da Categoria</Label>
                  <Input name="name" defaultValue={editingCategory.name} required />
                </div>
                <div className="grid gap-2">
                  <Label>Tipo</Label>
                  <Select name="type" defaultValue={editingCategory.type}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="income">Entrada (Receber)</SelectItem>
                      <SelectItem value="expense">Saída (Pagar)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsEditDialogOpen(false)}>Cancelar</Button>
                <Button type="submit" disabled={loading}>
                  {loading && <Loader2 className="mr-2 size-4 animate-spin" />}
                  Salvar
                </Button>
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
