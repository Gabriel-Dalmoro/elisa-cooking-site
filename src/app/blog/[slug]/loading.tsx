// Shown while an article is fetched from Notion (each article page is built on request)
export default function Loading() {
    return (
        <main className="min-h-screen bg-stone-50 pb-20" aria-busy="true" aria-label="Chargement de l’article">
            <div className="h-[40vh] w-full animate-pulse bg-stone-200" />
            <div className="container mx-auto max-w-3xl px-4 -mt-16 relative">
                <div className="space-y-4 rounded-[2rem] bg-white p-8 shadow-xl md:p-12">
                    <div className="h-4 w-32 animate-pulse rounded-full bg-stone-200" />
                    <div className="h-10 w-4/5 animate-pulse rounded-xl bg-stone-200" />
                    <div className="space-y-3 pt-6">
                        {[100, 95, 90, 98, 70].map(w => (
                            <div key={w} className="h-4 animate-pulse rounded-full bg-stone-100" style={{ width: `${w}%` }} />
                        ))}
                    </div>
                </div>
            </div>
        </main>
    );
}
