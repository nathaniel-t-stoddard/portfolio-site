// The Fleet Readiness ontology, copied from foundry/ontology/ontology.yaml in the project repository
// (object types, link types, Actions and Functions). Property counts and names are the YAML's own;
// which objects an operation touches is read from its parameters and description.
export type ObjectType = {
  name: string;
  description: string;
  key: string;
  properties: number;
  sample: string[];
};
export type LinkType = { from: string; to: string; name: string; back: string };
export type Operation = {
  name: string;
  kind: "Action" | "Function";
  description: string;
  touches: string[];
};

export const objectTypes: ObjectType[] = [
  {
    name: "Depot",
    description:
      "A maintenance and supply site that owns assets, inventory and technicians.",
    key: "depotId",
    properties: 5,
    sample: ["depotId", "name", "region", "latitude", "longitude"],
  },
  {
    name: "Asset",
    description:
      "A serialized piece of equipment (aircraft, vehicle, generator, MHE) and its readiness.",
    key: "assetId",
    properties: 33,
    sample: [
      "assetId",
      "serialNumber",
      "assetType",
      "assetTypeName",
      "depotId",
      "inServiceDate",
    ],
  },
  {
    name: "WorkOrder",
    description: "A corrective or preventive maintenance job against an asset.",
    key: "workOrderId",
    properties: 19,
    sample: [
      "workOrderId",
      "assetId",
      "depotId",
      "workOrderType",
      "faultCode",
      "priority",
    ],
  },
  {
    name: "Part",
    description: "A stock-numbered repair part (NSN format).",
    key: "partNumber",
    properties: 6,
    sample: [
      "partNumber",
      "nomenclature",
      "compatibleAssetType",
      "unitCostUsd",
      "leadTimeDays",
      "criticality",
    ],
  },
  {
    name: "InventoryPosition",
    description: "Stock of one part at one depot.",
    key: "positionId",
    properties: 9,
    sample: [
      "positionId",
      "depotId",
      "partNumber",
      "qtyOnHand",
      "qtyReserved",
      "qtyAvailable",
    ],
  },
  {
    name: "Mission",
    description:
      "A scheduled tasking that requires mission-capable assets of a given type.",
    key: "missionId",
    properties: 10,
    sample: [
      "missionId",
      "name",
      "depotId",
      "assetTypeRequired",
      "qtyRequired",
      "startAt",
    ],
  },
  {
    name: "Technician",
    description:
      "A maintainer at a depot, with a skill and certification level.",
    key: "technicianId",
    properties: 6,
    sample: [
      "technicianId",
      "fullName",
      "depotId",
      "skill",
      "certificationLevel",
      "openAssignments",
    ],
  },
  {
    name: "TransferLane",
    description:
      "Ground freight lane between two depots with estimated transit time.",
    key: "laneId",
    properties: 5,
    sample: [
      "laneId",
      "originDepotId",
      "destinationDepotId",
      "distanceKm",
      "transitHours",
    ],
  },
  {
    name: "PartTransfer",
    description:
      "A lateral transfer of parts between depots, created by the TransferPart action.",
    key: "transferId",
    properties: 11,
    sample: [
      "transferId",
      "partNumber",
      "originDepotId",
      "destinationDepotId",
      "quantity",
      "workOrderId",
    ],
  },
];

export const linkTypes: LinkType[] = [
  {
    from: "Asset",
    to: "Depot",
    name: "depot",
    back: "assets",
  },
  {
    from: "WorkOrder",
    to: "Asset",
    name: "asset",
    back: "workOrders",
  },
  {
    from: "WorkOrder",
    to: "Part",
    name: "awaitingPart",
    back: "awaitingWorkOrders",
  },
  {
    from: "WorkOrder",
    to: "Technician",
    name: "technician",
    back: "workOrders",
  },
  {
    from: "InventoryPosition",
    to: "Depot",
    name: "depot",
    back: "inventoryPositions",
  },
  {
    from: "InventoryPosition",
    to: "Part",
    name: "part",
    back: "inventoryPositions",
  },
  {
    from: "Mission",
    to: "Depot",
    name: "depot",
    back: "missions",
  },
  {
    from: "Technician",
    to: "Depot",
    name: "depot",
    back: "technicians",
  },
  {
    from: "TransferLane",
    to: "Depot",
    name: "origin",
    back: "outboundLanes",
  },
  {
    from: "PartTransfer",
    to: "WorkOrder",
    name: "workOrder",
    back: "partTransfers",
  },
  {
    from: "PartTransfer",
    to: "Part",
    name: "part",
    back: "transfers",
  },
];

export const operations: Operation[] = [
  {
    name: "createWorkOrder",
    kind: "Action",
    description: "Open a corrective or preventive work order against an asset.",
    touches: ["Asset", "WorkOrder", "Part"],
  },
  {
    name: "transferPart",
    kind: "Action",
    description:
      "Lateral transfer of stock to restore an asset waiting on supply.",
    touches: [
      "Part",
      "Depot",
      "WorkOrder",
      "PartTransfer",
      "InventoryPosition",
    ],
  },
  {
    name: "receivePartTransfer",
    kind: "Action",
    description:
      "Confirm receipt; the linked work order moves from supply hold to in-work.",
    touches: ["PartTransfer", "WorkOrder"],
  },
  {
    name: "completeWorkOrder",
    kind: "Action",
    description: "Close a work order with labor hours and notes.",
    touches: ["WorkOrder"],
  },
  {
    name: "assignTechnician",
    kind: "Action",
    description: "Put a technician on a work order.",
    touches: ["WorkOrder", "Technician"],
  },
  {
    name: "updateAssetStatus",
    kind: "Action",
    description:
      "Commander-level override of the CMMS-reported status, with a mandatory justification.",
    touches: ["Asset"],
  },
  {
    name: "readinessScore",
    kind: "Function",
    description:
      "Explainable 0-100 readiness score for one asset (optionally with what-if overrides).",
    touches: ["Asset"],
  },
  {
    name: "fleetReadinessByDepot",
    kind: "Function",
    description:
      "Mission-capable rate and NMC breakdown per depot (optionally for one asset type).",
    touches: ["Depot", "Asset"],
  },
  {
    name: "recommendPartTransfers",
    kind: "Function",
    description:
      "Optimal lateral part transfers to maximize mission-weighted assets restored within a horizon.",
    touches: [
      "Part",
      "InventoryPosition",
      "TransferLane",
      "WorkOrder",
      "Mission",
    ],
  },
];
