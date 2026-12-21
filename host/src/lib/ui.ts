import { SaveMethod } from "../psd2json";
import { arrayForEach } from "./es3";
import { isValidTemplate } from "./filetemplate";
import { saveFileDialog } from "./fileutil";
import { indexControls } from "./uiutils";

const TEXT_FIELD_WIDTH = 30;

const DIALOG_RESOURCE = `dialog {
  text: 'Export to JSON',
  orientation: 'row',
  alignChildren: 'fill',
  
  grpContent: Group {
    orientation: 'column',
    alignChildren: 'fill',

    tpExportMode: Panel {
      type: 'tabbedpanel',
      alignChildren: ['fill', 'fill'],
      
      tActiveDocument: Panel {
        type: 'tab',
        text: 'Current document',
        orientation: 'column',
        alignChildren: 'fill',
        
        grpJsonFile: Group {
          orientation: 'row',
          alignChildren: 'fill',
          lblJsonFile: StaticText {
            text: 'JSON file',
          },
          edtJsonFile: EditText {
            characters: ${TEXT_FIELD_WIDTH},
          },
          btnJsonFile: Button {
            text: 'Browse…'
          },
        },
  
        grpLayerFolder: Group {
          orientation: 'row',
          lblImageFolderName: StaticText {
            text: 'Layer folder',
          },
          edtImageFolderName: EditText {
            text: 'layers',
            characters: ${TEXT_FIELD_WIDTH},
          },
        },
      },
      
      tBatch: Panel {
        type: 'tab',
        text: 'Batch',
        orientation: 'column',
        alignChildren: 'fill',
        
        grpInputDocs: Group {
          orientation: 'row',
          lblInputDocs: StaticText {
            text: 'Documents',
          },
          lblInputDocsFeedback: StaticText {
            text: '(not set)',
          },
          btnInputDocs: Button {
            text: 'Select…',
          },
        },
        
        grpJsonTemplate: Group {
          orientation: 'row',
          lblJsonTemplate: StaticText {
            text: 'JSON file',
          },
          edtJsonTemplate: EditText {
            characters: ${TEXT_FIELD_WIDTH},
          },
        },
  
        grpLayerFolderTemplate: Group {
          orientation: 'row',
          lblImageFolderTemplate: StaticText {
            text: 'Layer folder',
          },
          edtImageFolderTemplate: EditText {
            text: 'layers',
            characters: ${TEXT_FIELD_WIDTH},
          },
        },
      },
    },
    
    grpLayerOptions: Group {
      orientation: 'row',
      alignChildren: ['fill', 'fill'],

      pnlInclude: Panel {
        text: 'Include',
        orientation: 'column',
        alignChildren: 'fill',
        
        radVisibleLayers: RadioButton { text: 'Visible layers', value: true },
        radAllLayers: RadioButton { text: 'All layers' },
      }

      pnlSaveMethod: Panel {
        text: 'Save method',
        orientation: 'column',
        alignChildren: 'fill',
        
        radSaveForWeb: RadioButton { text: 'Save for Web', value: true },
        radSaveAs: RadioButton { text: 'Save as' },
      }
    }
    
    pnlExportOptions: Panel {
      text: 'Options',
      orientation: 'column',
      alignChildren: 'fill',
      
      cbMergeLayerSets: Checkbox {
        text: 'Merge layer sets',
      },
      
      cbFlattenOpacity: Checkbox {
        text: 'Flatten opacity',
      },
      
      cbOutsideBounds: Checkbox {
        text: 'Include layer content outside the canvas',
      },
    },
  },

  grpTopButtons: Group {
    alignment: ['right', 'top'],
    orientation: 'column',
    btnExport: Button { text: 'Export' },
    btnCancel: Button { text: 'Cancel' },
  },
}`;

function replaceBoundsH(bounds: Bounds, left: number, right: number) {
  const { top, bottom } = bounds;
  return { left, top, right, bottom };
}

function num(value: number | undefined | null): number {
  return value == null ? NaN : value;
}

export function promptForJsonFile(
  documentName: string | undefined,
  suggestedFile: File | null,
) {
  const space = documentName ? " " : "";
  return saveFileDialog({
    prompt: `Export ${documentName}${space}to JSON`,
    filter: "JSON files:*.json;All files:*.*",
    initial: suggestedFile,
  });
}

function fillParentX(panel: Panel) {
  panel.bounds = replaceBoundsH(
    panel.bounds,
    0,
    num(panel.parent.bounds.width),
  ) as Bounds;
}

function gridWithGrowingCenterColumn(panel: Panel) {
  const panelWidth = num(panel.bounds.width);
  const { left: panelMarginLeft, right: panelMarginRight } =
    panel.margins as Margins;
  const innerWidth = panelWidth - panelMarginLeft - panelMarginRight;

  let wLeft = 0;
  let wRight = 0;

  arrayForEach(panel.children, (rowGroup) => {
    if (rowGroup instanceof Group) {
      const [chLeft, , chRight] = rowGroup.children;
      wLeft = Math.max(wLeft, chLeft?.bounds.width ?? 0);
      wRight = Math.max(wRight, chRight?.bounds.width ?? 0);
    }
  });

  arrayForEach(panel.children, (rowGroup) => {
    if (rowGroup instanceof Group) {
      rowGroup.bounds = replaceBoundsH(
        rowGroup.bounds,
        panelMarginLeft,
        panelWidth - panelMarginRight,
      ) as Bounds;
      const [chLeft, chCenter, chRight] = rowGroup.children;
      if (chLeft?.bounds)
        chLeft.bounds = replaceBoundsH(chLeft.bounds, 0, wLeft) as Bounds;
      if (chRight?.bounds)
        chRight.bounds = replaceBoundsH(
          chRight.bounds,
          innerWidth - wRight,
          innerWidth,
        ) as Bounds;
      if (chCenter?.bounds)
        chCenter.bounds = replaceBoundsH(
          chCenter.bounds,
          wLeft + 10,
          innerWidth - wRight - 10,
        ) as Bounds;
    }
  });
}

type FileSource = "fileBrowser" | "textField";
type OperationMode = "activeDocument" | "batch";

export interface UIResponseCommon {
  includeAllLayers: boolean;
  mergeLayerSets: boolean;
  flattenOpacity: boolean;
  outsideBounds: boolean;
  saveMethod: SaveMethod;
}

export interface ActiveDocumentResponse extends UIResponseCommon {
  type: "activeDocument";
  jsonFile: File;
  imageFolderName: string;
}

export interface BatchResponse extends UIResponseCommon {
  type: "batch";
  files: File[];
  jsonTemplate: string;
  imageFolderTemplate: string;
}

export interface CancelResponse {
  type: "cancel";
}

export type UIResponse =
  | ActiveDocumentResponse
  | BatchResponse
  | CancelResponse;

export interface OptionsDialogState {
  allowActiveDocument?: boolean;
  activeDocumentName?: string;
  jsonFile?: File | null;
  imageFolderName?: string | undefined;
  jsonTemplate?: string | undefined;
  imageFolderTemplate?: string | undefined;
}

const DEFAULT_IMAGE_FOLDER_NAME = "layers";
const DEFAULT_BATCH_JSON_TEMPLATE = "*.json";
const DEFAULT_BATCH_IMAGE_FOLDER_TEMPLATE = "*_layers";

function summarizeFileSet(files: ReadonlyArray<File>): string {
  switch (files.length) {
    case 0:
      return "None selected";
    case 1:
      return files[0].displayName;
    default:
      return `${files.length} files selected`;
  }
}

function booleanDefault(
  value: boolean | null | undefined,
  defaultValue: boolean,
): boolean {
  return value == null ? defaultValue : value;
}

export function runOptionsDialog(state?: OptionsDialogState): UIResponse {
  const win = new Window(DIALOG_RESOURCE as any);
  const controlIndex = indexControls(win);

  const btnCancel = controlIndex.btnCancel as Button;
  const btnExport = controlIndex.btnExport as Button;
  const btnInputDocs = controlIndex.btnInputDocs as Button;
  const btnJsonFile = controlIndex.btnJsonFile as Button;
  const cbFlattenOpacity = controlIndex.cbFlattenOpacity as Checkbox;
  const cbMergeLayerSets = controlIndex.cbMergeLayerSets as Checkbox;
  const cbOutsideBounds = controlIndex.cbOutsideBounds as Checkbox;
  const edtImageFolderName = controlIndex.edtImageFolderName as EditText;
  const edtImageFolderTemplate =
    controlIndex.edtImageFolderTemplate as EditText;
  const edtJsonFile = controlIndex.edtJsonFile as EditText;
  const edtJsonTemplate = controlIndex.edtJsonTemplate as EditText;
  const lblInputDocsFeedback = controlIndex.lblInputDocsFeedback as StaticText;
  const radAllLayers = controlIndex.radAllLayers as RadioButton;
  const radSaveForWeb = controlIndex.radSaveForWeb as RadioButton;
  const tBatch = controlIndex.tBatch as Tab;
  const tActiveDocument = controlIndex.tActiveDocument as Tab;
  const tpExportMode = controlIndex.tpExportMode as TabbedPanel;

  const allowActiveDocument = booleanDefault(state?.allowActiveDocument, true);
  const activeDocumentName = state?.activeDocumentName;
  let jsonFile = state?.jsonFile ?? null;
  edtImageFolderName.text = state?.imageFolderName ?? DEFAULT_IMAGE_FOLDER_NAME;
  edtJsonTemplate.text = state?.jsonTemplate ?? DEFAULT_BATCH_JSON_TEMPLATE;
  edtImageFolderTemplate.text =
    state?.imageFolderTemplate ?? DEFAULT_BATCH_IMAGE_FOLDER_TEMPLATE;

  let accept = false;
  let showCount = 0;
  let jsonFileSource: FileSource = "fileBrowser";
  let batchFiles: File[] = [];

  function selectedOperationMode(): OperationMode {
    return tpExportMode.selection === tActiveDocument
      ? "activeDocument"
      : "batch";
  }

  function sync() {
    let newFileText: string = "";

    if (jsonFileSource === "textField") {
      newFileText = edtJsonFile.text;
      jsonFile = newFileText ? new File(newFileText) : null;
    }

    newFileText = jsonFile ? jsonFile.fsName : "";
    if (newFileText !== edtJsonFile.text) {
      edtJsonFile.text = newFileText;
    }

    lblInputDocsFeedback.text = summarizeFileSet(batchFiles);

    switch (selectedOperationMode()) {
      case "activeDocument":
        {
          btnExport.enabled = allowActiveDocument && jsonFile != null;
        }
        break;
      case "batch":
        {
          btnExport.enabled =
            batchFiles.length > 0 &&
            isValidTemplate(edtJsonTemplate.text) &&
            isValidTemplate(edtImageFolderTemplate.text);
        }
        break;
    }
  }

  function tweakLayout() {
    try {
      fillParentX(tActiveDocument);
      gridWithGrowingCenterColumn(tActiveDocument);
      fillParentX(tBatch);
      gridWithGrowingCenterColumn(tBatch);
    } catch (e: any) {
      alert(`tweakLayout error line ${e.line}: ${e}`);
    }
  }

  function onFirstShow() {
    tweakLayout();
    tpExportMode.selection = allowActiveDocument ? 0 : 1;
    sync();
  }

  win.onShow = () => {
    if (showCount++ === 0) {
      onFirstShow();
    }
  };

  tpExportMode.onChange = () => {
    sync();
  };

  edtJsonFile.onChange = () => {
    jsonFileSource = "textField";
    sync();
  };

  btnJsonFile.onClick = () => {
    const newJsonFile = promptForJsonFile(activeDocumentName, jsonFile);
    if (newJsonFile) {
      jsonFile = newJsonFile;
      jsonFileSource = "fileBrowser";
      sync();
    }
  };

  btnInputDocs.onClick = () => {
    const chosenFiles = File.openDialog("Select files to export", "", true);
    if (chosenFiles?.length > 0) {
      batchFiles = chosenFiles;
      sync();
    }
  };

  btnExport.onClick = () => {
    accept = true;
    win.close();
  };

  btnCancel.onClick = () => {
    accept = false;
    win.close();
  };

  win.show();

  const commonResponse: UIResponseCommon = {
    includeAllLayers: radAllLayers.value,
    mergeLayerSets: cbMergeLayerSets.value,
    flattenOpacity: cbFlattenOpacity.value,
    outsideBounds: cbOutsideBounds.value,
    saveMethod: radSaveForWeb.value ? "saveForWeb" : "saveAs",
  };

  if (accept) {
    switch (selectedOperationMode()) {
      case "activeDocument":
        {
          if (allowActiveDocument && jsonFile) {
            return {
              type: "activeDocument",
              jsonFile,
              imageFolderName: edtImageFolderName.text,
              ...commonResponse,
            };
          }
        }
        break;
      case "batch":
        {
          if (batchFiles.length > 0) {
            return {
              type: "batch",
              files: batchFiles,
              jsonTemplate: edtJsonTemplate.text,
              imageFolderTemplate: edtImageFolderTemplate.text,
              ...commonResponse,
            };
          }
        }
        break;
    }
  }

  return { type: "cancel" };
}
