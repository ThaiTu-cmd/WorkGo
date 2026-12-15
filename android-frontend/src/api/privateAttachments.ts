export type AttachmentKind='cancellation'|'report'|'sanction';
export type PrivateFile={id?:string;storedFileId?:string;originalName?:string;mimeType?:string;sizeBytes?:number;[key:string]:unknown};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function checked(id:string){if(!uuid.test(id))throw new Error('Invalid attachment id');return id;}
export function attachmentRoutes(kind:AttachmentKind,id:string){
 checked(id);
 if(kind==='cancellation')return {list:`/order/orders/${id}/cancellation-files`,upload:`/order/orders/${id}/files?context=CANCELLATION`,download:(file:string)=>`/order/orders/${id}/files/${checked(file)}/download-url`,content:(file:string)=>`/order/orders/files/${checked(file)}/content`,field:'storedFileId',owner:'orderId'};
 const base=kind==='report'?`/trust/reports/${id}/evidence`:`/identity/sanctions/${id}/appeal-files`;
 return {list:base,upload:base,download:(file:string)=>kind==='report'?`/trust/evidence/${checked(file)}/download-url`:`${base}/${checked(file)}/download-url`,content:(file:string)=>kind==='report'?`/trust/evidence/${checked(file)}/content`:`${base}/${checked(file)}/content`,field:'id',owner:kind==='report'?'reportId':'sanctionId'};
}
