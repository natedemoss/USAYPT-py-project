import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Copy, Download, Check } from "lucide-react";
import { pythonScript } from "@/lib/pythonScript";
import { useToast } from "@/hooks/use-toast";

const PythonScriptViewer = () => {
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(pythonScript);
      setCopied(true);
      toast({
        title: "Copied!",
        description: "Python script copied to clipboard",
      });
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      toast({
        title: "Failed to copy",
        description: "Please try again or download the file",
        variant: "destructive",
      });
    }
  };

  const handleDownload = () => {
    const blob = new Blob([pythonScript], { type: "text/x-python" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "m3_flashbulb_analysis.py";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast({
      title: "Downloaded!",
      description: "m3_flashbulb_analysis.py saved",
    });
  };

  return (
    <Card className="border-border">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
        <CardTitle className="text-lg font-semibold">
          Complete Python Script
        </CardTitle>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleCopy}
            className="gap-2"
          >
            {copied ? (
              <Check className="h-4 w-4" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
            {copied ? "Copied" : "Copy"}
          </Button>
          <Button
            variant="default"
            size="sm"
            onClick={handleDownload}
            className="gap-2"
          >
            <Download className="h-4 w-4" />
            Download .py
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="relative">
          <pre className="overflow-auto rounded-lg bg-muted p-4 text-sm max-h-[500px] font-mono">
            <code className="text-foreground">{pythonScript}</code>
          </pre>
        </div>
      </CardContent>
    </Card>
  );
};

export default PythonScriptViewer;
