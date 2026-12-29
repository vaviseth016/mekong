import { ShieldAlert, ShieldCheck } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export default function SafetyPage() {
  return (
    <article className="mx-auto max-w-3xl rounded-card border border-border bg-card p-6 sm:p-8 shadow-card space-y-6 khmer-safe">
      <header className="space-y-1 border-b border-border pb-4">
        <h1 className="text-2xl font-bold text-foreground">
          គន្លឹះសុវត្ថិភាព (Safety Tips)
        </h1>
        <p className="text-sm text-muted-foreground">
          Protect yourself when buying or selling on Mekong (មេគង្គ)
        </p>
      </header>

      <Alert variant="warning">
        <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
        <div className="space-y-1">
          <AlertTitle>ហាមផ្ទេរប្រាក់កក់មុនឃើញទំនិញផ្ទាល់</AlertTitle>
          <AlertDescription>
            Never send advance deposits via bank transfer or e-wallet before
            inspecting the item in person.
          </AlertDescription>
        </div>
      </Alert>

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-foreground">
          <ShieldCheck className="h-5 w-5 text-verified" strokeWidth={1.75} aria-hidden="true" />
          <span>វិធានការការពារសំខាន់ៗ</span>
        </h2>
        <ul className="list-disc pl-6 space-y-2 text-[15px]">
          <li>ជួបគ្នានៅទីតាំងសាធារណៈដែលមានមនុស្សច្រើន និងមានពន្លឺគ្រប់គ្រាន់ (ឧ. ផ្សារទំនើប ហាងកាហ្វេ ឬប៉ុស្តិ៍នគរបាល)។</li>
          <li>ពិនិត្យទំនិញ និងឯកសារម្ចាស់កម្មសិទ្ធិ (ឧ. កាតគ្រីយានយន្ត ឬប្រអប់ទូរស័ព្ទ) មុននឹងទូទាត់ប្រាក់។</li>
          <li>ប្រុងប្រយ័ត្នចំពោះតម្លៃថោកខុសប្រក្រតី ឬអ្នកលក់ដែលបង្ខំឱ្យផ្ទេរប្រាក់ភ្លាមៗ។</li>
          <li>ប្រសិនបើសង្ស័យថាជាការបោកប្រាស់ សូមចុចប៊ូតុង &ldquo;រាយការណ៍ទំនិញ&rdquo; លើទំព័រទំនិញ។</li>
        </ul>
      </section>
    </article>
  );
}
