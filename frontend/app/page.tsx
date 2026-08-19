import Camera from "@/components/Camera";

export default function Home() {
  return (
    <main className="min-h-screen p-8">
      <h1 className="mb-6 text-3xl font-bold">
        Air Drawing AI Pictionary
      </h1>

      <div className="mx-auto max-w-3xl">
        <Camera />
      </div>
    </main>
  );
}