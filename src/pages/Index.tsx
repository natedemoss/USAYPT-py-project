import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Code, BarChart3, Info } from "lucide-react";
import PythonScriptViewer from "@/components/PythonScriptViewer";
import WebAnalyzer from "@/components/WebAnalyzer";

const Index = () => {
  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-8">
        <header className="mb-8 text-center">
          <h1 className="text-3xl font-bold text-foreground md:text-4xl">
            M3 Flashbulb Blackbody Analyzer
          </h1>
          <p className="mt-2 text-muted-foreground">
            Broadband photometry analysis using cellophane filter intensity
            ratios
          </p>
        </header>

        <Card className="mb-8 border-border bg-card">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Info className="h-4 w-4" />
              Physical Assumptions
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-2 text-sm text-muted-foreground md:grid-cols-2">
              <li className="flex items-start gap-2">
                <span className="text-primary">•</span>
                Blackbody emission with time-varying temperature
              </li>
              <li className="flex items-start gap-2">
                <span className="text-primary">•</span>
                Broad, non-ideal cellophane filter responses (unknown spectra)
              </li>
              <li className="flex items-start gap-2">
                <span className="text-primary">•</span>
                Only intensity ratios are physically meaningful
              </li>
              <li className="flex items-start gap-2">
                <span className="text-primary">•</span>
                Internal calibration at peak intensity (assumed T₀ ≈ 2800 K)
              </li>
              <li className="flex items-start gap-2">
                <span className="text-primary">•</span>
                No RGB labels, central wavelengths, or transmission curves
              </li>
              <li className="flex items-start gap-2">
                <span className="text-primary">•</span>
                Temperature constrained to 1000 K – 4000 K range
              </li>
            </ul>
          </CardContent>
        </Card>

        <Tabs defaultValue="python" className="space-y-6">
          <TabsList className="grid w-full max-w-md grid-cols-2 mx-auto">
            <TabsTrigger value="python" className="gap-2">
              <Code className="h-4 w-4" />
              Python Script
            </TabsTrigger>
            <TabsTrigger value="web" className="gap-2">
              <BarChart3 className="h-4 w-4" />
              Web Preview
            </TabsTrigger>
          </TabsList>

          <TabsContent value="python" className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Download the complete Python script for local execution with NumPy,
              SciPy, and Matplotlib. Run{" "}
              <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
                python m3_flashbulb_analysis.py --generate-samples
              </code>{" "}
              to create test data.
            </p>
            <PythonScriptViewer />
          </TabsContent>

          <TabsContent value="web" className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Quick preview analyzer. Upload CSV files with columns: time, I1, I2,
              I3. For full accuracy, use the Python script.
            </p>
            <WebAnalyzer />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default Index;
