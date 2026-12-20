"use client";

import { Clipboard, LockKeyhole, Upload } from "lucide-react";
import { useShell } from "@/components/shell/context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { FileInput, FileInputDropzone, FileInputTrigger } from "@/components/ui/file-input";
import { Separator } from "@/components/ui/separator";

export function HeroDrop() {
  const shell = useShell();

  return (
    <Card className="gap-0 p-0">
      <CardHeader className="flex flex-row items-start justify-between gap-4 p-6 pb-4">
        <div className="space-y-1">
          <CardTitle className="text-xl">Drop anything</CardTitle>
          <CardDescription>
            We read the file, name what it is and suggest the tool that handles it.
          </CardDescription>
        </div>
        <Upload className="size-5 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
      </CardHeader>
      <CardContent className="px-6 pb-6">
        <FileInput
          multiple
          value={[]}
          onValueChange={(files) => {
            if (files.length) shell.openFiles(files);
          }}
        >
          <FileInputDropzone className="min-h-[156px] w-full gap-4 p-6">
            {(state) => (
              <>
                <p className="text-sm font-medium text-foreground">
                  {state.dragging ? "Drop files to open" : "Drag and drop files here, or choose an action"}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <FileInputTrigger className="h-9 border-transparent bg-primary px-4 text-sm text-primary-foreground shadow-xs hover:bg-primary/90 hover:text-primary-foreground">
                    Choose file
                  </FileInputTrigger>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={(e) => {
                      e.stopPropagation();
                      shell.pasteFromClipboard();
                    }}
                  >
                    <Clipboard className="size-4" aria-hidden="true" />
                    <span>Paste</span>
                  </Button>
                </div>
              </>
            )}
          </FileInputDropzone>
        </FileInput>
      </CardContent>
      <Separator />
      <CardFooter className="justify-between px-6 py-3.5 text-xs text-muted-foreground">
        <Badge variant="secondary" className="gap-1.5 font-normal">
          <LockKeyhole className="size-3" aria-hidden="true" />
          Nothing leaves this device
        </Badge>
        <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
          Ctrl V
        </kbd>
      </CardFooter>
    </Card>
  );
}
