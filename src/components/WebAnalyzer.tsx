import { useState, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Upload, Play, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

interface BulbData {
  name: string;
  time: number[];
  I1: number[];
  I2: number[];
  I3: number[];
  temperature?: number[];
  peakIndex?: number;
}

// Physical constants
const T_MIN = 1000;
const T_MAX = 4000;
const T_REFERENCE = 2800;

const WebAnalyzer = () => {
  const [bulbData, setBulbData] = useState<BulbData[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzed, setAnalyzed] = useState(false);
  const { toast } = useToast();

  const parseCSV = (text: string, fileName: string): BulbData | null => {
    const lines = text.trim().split("\n");
    if (lines.length < 2) return null;

    const time: number[] = [];
    const I1: number[] = [];
    const I2: number[] = [];
    const I3: number[] = [];

    // Skip header, parse data
    for (let i = 1; i < lines.length; i++) {
      const parts = lines[i].split(",").map((s) => parseFloat(s.trim()));
      if (parts.length >= 4 && parts.every((p) => !isNaN(p))) {
        time.push(parts[0]);
        I1.push(Math.max(parts[1], 1e-10));
        I2.push(Math.max(parts[2], 1e-10));
        I3.push(Math.max(parts[3], 1e-10));
      }
    }

    if (time.length === 0) return null;

    return {
      name: fileName.replace(/\.[^/.]+$/, ""),
      time,
      I1,
      I2,
      I3,
    };
  };

  const handleFileUpload = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const files = event.target.files;
      if (!files) return;

      Array.from(files).forEach((file) => {
        const reader = new FileReader();
        reader.onload = (e) => {
          const text = e.target?.result as string;
          const data = parseCSV(text, file.name);
          if (data) {
            setBulbData((prev) => {
              // Check if already exists
              const exists = prev.some((b) => b.name === data.name);
              if (exists) {
                toast({
                  title: "File already loaded",
                  description: `${data.name} is already in the list`,
                });
                return prev;
              }
              return [...prev, data];
            });
            setAnalyzed(false);
            toast({
              title: "File loaded",
              description: `${data.name}: ${data.time.length} data points`,
            });
          } else {
            toast({
              title: "Failed to parse",
              description: `Could not parse ${file.name}`,
              variant: "destructive",
            });
          }
        };
        reader.readAsText(file);
      });
      event.target.value = "";
    },
    [toast]
  );

  const removeBulb = (name: string) => {
    setBulbData((prev) => prev.filter((b) => b.name !== name));
    setAnalyzed(false);
  };

  // Simplified Planck-based ratio prediction
  const predictRatioChange = (T: number, T_peak: number): [number, number] => {
    // Wien displacement approximation for ratio changes
    const ratio = T_peak / T;
    // Simplified model: shorter wavelength band changes more than longer
    const pred_R12 = Math.pow(ratio, 1.5);
    const pred_R13 = Math.pow(ratio, 2.0);
    return [pred_R12, pred_R13];
  };

  const fitTemperature = (
    R12: number[],
    R13: number[],
    peakIndex: number
  ): number[] => {
    const R12_peak = R12[peakIndex];
    const R13_peak = R13[peakIndex];
    const temperatures: number[] = [];

    for (let i = 0; i < R12.length; i++) {
      const delta_R12 = R12[i] / R12_peak;
      const delta_R13 = R13[i] / R13_peak;

      // Grid search for best temperature
      let bestT = T_REFERENCE;
      let bestError = Infinity;

      for (let T = T_MIN; T <= T_MAX; T += 10) {
        const [pred_R12, pred_R13] = predictRatioChange(T, T_REFERENCE);
        const error =
          Math.pow(delta_R12 - pred_R12, 2) + Math.pow(delta_R13 - pred_R13, 2);
        if (error < bestError) {
          bestError = error;
          bestT = T;
        }
      }

      temperatures.push(bestT);
    }

    return temperatures;
  };

  const analyzeData = () => {
    if (bulbData.length === 0) {
      toast({
        title: "No data",
        description: "Please upload CSV files first",
        variant: "destructive",
      });
      return;
    }

    setAnalyzing(true);

    setTimeout(() => {
      const updatedData = bulbData.map((bulb) => {
        // Find peak frame
        const totalIntensity = bulb.I1.map(
          (v, i) => v + bulb.I2[i] + bulb.I3[i]
        );
        const peakIndex = totalIntensity.indexOf(Math.max(...totalIntensity));

        // Compute ratios
        const R12 = bulb.I1.map((v, i) => v / bulb.I2[i]);
        const R13 = bulb.I1.map((v, i) => v / bulb.I3[i]);

        // Fit temperature
        const temperature = fitTemperature(R12, R13, peakIndex);

        return {
          ...bulb,
          temperature,
          peakIndex,
        };
      });

      setBulbData(updatedData);
      setAnalyzing(false);
      setAnalyzed(true);

      toast({
        title: "Analysis complete",
        description: `Processed ${updatedData.length} bulb(s)`,
      });
    }, 500);
  };

  // Prepare chart data
  const temperatureChartData =
    analyzed && bulbData.length > 0
      ? bulbData[0].time.map((t, i) => {
          const point: Record<string, number> = { time: t };
          bulbData.forEach((bulb) => {
            if (bulb.temperature) {
              point[bulb.name] = bulb.temperature[i];
            }
          });
          return point;
        })
      : [];

  const intensityChartData =
    bulbData.length > 0
      ? bulbData[0].time.map((t, i) => ({
          time: t,
          I1: bulbData[0].I1[i],
          I2: bulbData[0].I2[i],
          I3: bulbData[0].I3[i],
        }))
      : [];

  const colors = ["hsl(220, 70%, 50%)", "hsl(30, 80%, 50%)", "hsl(150, 60%, 40%)"];

  return (
    <div className="space-y-6">
      <Card className="border-border">
        <CardHeader>
          <CardTitle className="text-lg">Upload CSV Data</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <div className="flex-1">
              <Label htmlFor="csv-upload">
                CSV files (time, I1, I2, I3 columns)
              </Label>
              <Input
                id="csv-upload"
                type="file"
                accept=".csv"
                multiple
                onChange={handleFileUpload}
                className="mt-1"
              />
            </div>
            <Button
              onClick={analyzeData}
              disabled={bulbData.length === 0 || analyzing}
              className="gap-2"
            >
              <Play className="h-4 w-4" />
              {analyzing ? "Analyzing..." : "Run Analysis"}
            </Button>
          </div>

          {bulbData.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {bulbData.map((bulb) => (
                <div
                  key={bulb.name}
                  className="flex items-center gap-2 rounded-full bg-secondary px-3 py-1 text-sm"
                >
                  <span className="text-secondary-foreground">{bulb.name}</span>
                  <span className="text-muted-foreground">
                    ({bulb.time.length} pts)
                  </span>
                  <button
                    onClick={() => removeBulb(bulb.name)}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {analyzed && temperatureChartData.length > 0 && (
        <Card className="border-border">
          <CardHeader>
            <CardTitle className="text-lg">
              Effective Color Temperature vs Time
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={temperatureChartData}>
                  <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                  <XAxis
                    dataKey="time"
                    label={{ value: "Time", position: "bottom", offset: -5 }}
                  />
                  <YAxis
                    domain={[T_MIN - 100, T_MAX + 100]}
                    label={{
                      value: "Temperature (K)",
                      angle: -90,
                      position: "insideLeft",
                    }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                    }}
                  />
                  <Legend />
                  {bulbData.map((bulb, i) => (
                    <Line
                      key={bulb.name}
                      type="monotone"
                      dataKey={bulb.name}
                      stroke={colors[i % colors.length]}
                      strokeWidth={2}
                      dot={false}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}

      {intensityChartData.length > 0 && (
        <Card className="border-border">
          <CardHeader>
            <CardTitle className="text-lg">
              Filter Intensities ({bulbData[0]?.name || "Bulb"})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={intensityChartData}>
                  <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                  <XAxis dataKey="time" />
                  <YAxis />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                    }}
                  />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="I1"
                    stroke={colors[0]}
                    strokeWidth={2}
                    dot={false}
                    name="Filter 1"
                  />
                  <Line
                    type="monotone"
                    dataKey="I2"
                    stroke={colors[1]}
                    strokeWidth={2}
                    dot={false}
                    name="Filter 2"
                  />
                  <Line
                    type="monotone"
                    dataKey="I3"
                    stroke={colors[2]}
                    strokeWidth={2}
                    dot={false}
                    name="Filter 3"
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}

      {analyzed && bulbData.length > 0 && (
        <Card className="border-border">
          <CardHeader>
            <CardTitle className="text-lg">Analysis Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {bulbData.map((bulb) => (
                <div
                  key={bulb.name}
                  className="rounded-lg border border-border bg-card p-4"
                >
                  <h4 className="font-semibold text-card-foreground">
                    {bulb.name}
                  </h4>
                  {bulb.temperature && bulb.peakIndex !== undefined && (
                    <div className="mt-2 space-y-1 text-sm text-muted-foreground">
                      <p>
                        Peak frame: {bulb.peakIndex} (t ={" "}
                        {bulb.time[bulb.peakIndex].toFixed(3)})
                      </p>
                      <p>
                        Peak T: {bulb.temperature[bulb.peakIndex].toFixed(0)} K
                      </p>
                      <p>
                        T range: {Math.min(...bulb.temperature).toFixed(0)} K to{" "}
                        {Math.max(...bulb.temperature).toFixed(0)} K
                      </p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default WebAnalyzer;
