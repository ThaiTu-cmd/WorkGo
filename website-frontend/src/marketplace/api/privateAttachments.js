const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function attachmentRoutes(kind,id){
 if(!uuid.test(id))throw new Error('Invalid attachment owner');
 if(kind==='cancellation')return {list:`/order/orders/${id}/cancellation-files`,upload:`/order/orders/${id}/files?context=CANCELLATION`,download:file=>`/order/orders/${id}/files/${checked(file)}/download-url`,content:file=>`/order/orders/files/${checked(file)}/content`,field:'storedFileId',owner:'orderId'};
 const base=kind==='report'?`/trust/reports/${id}/evidence`:kind==='sanction'?`/identity/sanctions/${id}/appeal-files`:null;
 if(!base)throw new Error('Invalid attachment kind');
 return {list:base,upload:base,download:file=>kind==='report'?`/trust/evidence/${checked(file)}/download-url`:`${base}/${checked(file)}/download-url`,content:file=>kind==='report'?`/trust/evidence/${checked(file)}/content`:`${base}/${checked(file)}/content`,field:'id',owner:kind==='report'?'reportId':'sanctionId'};
}
function checked(id){if(!uuid.test(id))throw new Error('Invalid attachment id');return id;}
export function privateDownloadUrl(path,expectedPath,origin){
 const value=path?.startsWith('/orders/files/')?'/api/v1/order'+path:path;
 const target=new URL(value,origin);
 if(target.origin!==origin||target.pathname!=='/api/v1'+expectedPath||!/^\?expires=\d+&signature=[0-9a-f]{64}$/i.test(target.search))throw new Error('Invalid private download URL');
 return target.pathname+target.search;
}
