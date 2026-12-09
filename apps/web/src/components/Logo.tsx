/** Logo oficial. Se cambia la versión según el tema (no se recolorea por CSS). */
export function Logo({ className = "h-8" }: { className?: string }) {
  return (
    <>
      <img src="/logo-sobre-oscuro.png" alt="WIM · Win in Marketplace" className={`${className} w-auto in-data-[theme=light]:hidden`} />
      <img src="/logo-sobre-claro.png" alt="WIM · Win in Marketplace" className={`${className} hidden w-auto in-data-[theme=light]:block`} />
    </>
  );
}
