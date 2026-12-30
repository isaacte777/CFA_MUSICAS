import { useEffect,useState } from 'react';
import { downloadPrivateDrumObject,privateDrumObjectPath,resolveDrumPdfLinks,type DrumPdfLinks } from '@/lib/drum-pdf';
export function usePrivateDrumPdf(rawUrl:string,enabled:boolean):DrumPdfLinks|null {
  const path=enabled?privateDrumObjectPath(rawUrl):null;
  const [download,setDownload]=useState<{path:string;url:string}|null>(null);
  useEffect(()=>{
    if(!path){setDownload(null);return;}
    let cancelled=false;let blobUrl:string|null=null;
    setDownload(null);
    void downloadPrivateDrumObject(path).then(blob=>{
      if(cancelled)return;
      blobUrl=URL.createObjectURL(blob);setDownload({path,url:blobUrl});
    }).catch(()=>{ if(!cancelled)setDownload(null); });
    return ()=>{cancelled=true;if(blobUrl)URL.revokeObjectURL(blobUrl);};
  },[path]);
  if(!enabled)return null;
  if(!path)return resolveDrumPdfLinks(rawUrl);
  return download?.path===path?{openUrl:download.url,embedUrl:download.url}:null;
}
