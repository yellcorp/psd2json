import { arrayFilter, arrayForEach, arrayMap } from "./lib/es3";
import { parseFileTemplate } from "./lib/filetemplate";
import { notNull } from "./lib/langutil";
import {
  ActiveDocumentResponse,
  BatchResponse,
  runOptionsDialog,
} from "./lib/ui";
import { exportDocument, LayerPredicate } from "./psd2json";

function getActiveDocument() {
  try {
    return app.activeDocument;
  } catch (getDocError) {
    return null;
  }
}

function getDocumentFile(doc: Document) {
  try {
    return doc.fullName;
  } catch (getDocFileError) {
    return null;
  }
}

function proposeJsonFile(psdPath: File) {
  const uriParts = psdPath.absoluteURI.split("/");
  const leaf = uriParts.pop()!;
  const leafParts = leaf.split(".");
  if (leafParts.length >= 2) {
    leafParts.pop();
  }
  leafParts.push("json");
  uriParts.push(leafParts.join("."));
  return new File(uriParts.join("/"));
}

function makeEnterLayerSetPredicate(
  mergeLayerSets: boolean,
  includeAllLayers: boolean,
): LayerPredicate {
  if (mergeLayerSets) {
    return (_) => false;
  }

  if (includeAllLayers) {
    return (_) => true;
  }

  return (l) => l.visible;
}

function makeExportLayerPredicate(includeAllLayers: boolean): LayerPredicate {
  if (includeAllLayers) {
    return (_) => true;
  }

  return (l) => l.visible;
}

function interpretImageFolder(jsonFile: File, imageFolderName: string): Folder {
  if (!imageFolderName) {
    return jsonFile.parent;
  }
  const pathParts = arrayFilter(
    imageFolderName.split(/[\x2F\x5C]/g),
    (p) => p.length > 0,
  );
  const escapedParts = arrayMap(pathParts, (p) => encodeURIComponent(p));
  return new Folder(jsonFile.parent.absoluteURI + "/" + escapedParts.join("/"));
}

function exportActiveDocument(
  document: Document,
  uiResponse: ActiveDocumentResponse,
) {
  const workingCopy = document.duplicate(
    `${document.name} (psd2json working copy)`,
  );

  const {
    jsonFile,
    imageFolderName,
    includeAllLayers,
    mergeLayerSets,
    flattenOpacity,
    outsideBounds,
    saveMethod,
  } = uiResponse;

  const imageFolder = interpretImageFolder(jsonFile, imageFolderName);

  exportDocument({
    document: workingCopy,
    jsonFile,
    imageFolder,
    flattenOpacity,
    outsideBounds,
    verbose: true,
    shouldEnterLayerSet: makeEnterLayerSetPredicate(
      mergeLayerSets,
      includeAllLayers,
    ),
    shouldExportLayer: makeExportLayerPredicate(includeAllLayers),
    saveMethod,
  });

  workingCopy.close(SaveOptions.DONOTSAVECHANGES);

  alert(`Exported “${document.name}” to “${jsonFile.fsName}”.`);
}

function shouldConvertToWorkingRGB(doc: Document): boolean {
  switch (doc.mode) {
    case DocumentMode.RGB:
      return doc.colorProfileType !== ColorProfile.WORKING;
    case DocumentMode.BITMAP:
    case DocumentMode.GRAYSCALE:
    case DocumentMode.INDEXEDCOLOR:
      return false;
    case DocumentMode.CMYK:
    case DocumentMode.LAB:
      return true;
    case DocumentMode.DUOTONE:
    case DocumentMode.MULTICHANNEL:
      throw new Error("Unsupported document mode: " + uneval(doc.mode));
  }
}

function makeDocumentPNGCompatible(document: Document) {
  if (shouldConvertToWorkingRGB(document)) {
    document.convertProfile("Working RGB", Intent.PERCEPTUAL, true, true);
  }
  if (document.bitsPerChannel !== BitsPerChannelType.EIGHT) {
    document.bitsPerChannel = BitsPerChannelType.EIGHT;
  }
}

function exportBatch(uiResponse: BatchResponse) {
  if (uiResponse.files.length === 0) return;

  const {
    files,
    jsonTemplate,
    imageFolderTemplate,
    includeAllLayers,
    mergeLayerSets,
    flattenOpacity,
    outsideBounds,
    saveMethod,
  } = uiResponse;

  const jsonFileFunc = parseFileTemplate(jsonTemplate);
  const imageFolderFunc = parseFileTemplate(imageFolderTemplate);

  const shouldEnterLayerSet = makeEnterLayerSetPredicate(
    mergeLayerSets,
    includeAllLayers,
  );
  const shouldExportLayer = makeExportLayerPredicate(includeAllLayers);

  const errors: Array<{ file: File; error: any }> = [];
  arrayForEach(uiResponse.files, (fileToExport) => {
    try {
      const jsonFile = new File(jsonFileFunc(fileToExport.fsName));
      const imageFolder = new Folder(imageFolderFunc(fileToExport.fsName));
      const document = app.open(fileToExport);
      try {
        app.activeDocument = document;
        makeDocumentPNGCompatible(document);

        exportDocument({
          document,
          jsonFile,
          imageFolder,
          flattenOpacity,
          outsideBounds,
          verbose: true,
          shouldEnterLayerSet,
          shouldExportLayer,
          saveMethod,
        });
      } finally {
        document.close(SaveOptions.DONOTSAVECHANGES);
      }
    } catch (exportError) {
      errors.push({
        file: fileToExport,
        error: exportError,
      });
    }
  });

  if (errors.length > 0) {
    const fileMessages = arrayMap(
      errors,
      ({ error, file }) => `${file.name}: ${uneval(error)}\n`,
    ).join("");
    alert(`Encountered errors while exporting:\n\n${fileMessages}`);
  } else {
    const plural = files.length === 1 ? "file" : "files";
    alert(`Exported ${files.length} ${plural} successfully.`);
  }
}

function exportInteractive() {
  const document = getActiveDocument();
  const docFile = document ? getDocumentFile(document) : null;
  const suggestedJsonFile = docFile ? proposeJsonFile(docFile) : null;

  const uiResponse = runOptionsDialog({
    allowActiveDocument: document != null,
    activeDocumentName: document?.name,
    jsonFile: suggestedJsonFile,
  });

  switch (uiResponse.type) {
    case "cancel":
      return;
    case "activeDocument":
      exportActiveDocument(notNull(document), uiResponse);
      break;
    case "batch":
      exportBatch(uiResponse);
      break;
  }
}

function testDialog() {
  const ret = runOptionsDialog({
    activeDocumentName: "EXAMPLE",
    jsonFile: new File("example.json"),

    imageFolderName: "example.json.d",
    jsonTemplate: "{path}.json",
    imageFolderTemplate: "{path}.json.d",
  });
  alert(uneval(ret));
}

$.global["org_yellcorp_psd2json"] = {
  exportDocument,
  exportInteractive,
  testDialog,
};
