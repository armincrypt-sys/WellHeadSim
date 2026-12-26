/* پیکربندی درخت API 6A 5K — برای تعویض کل درخت، فقط این فایل + SVG جدید لازم است */
WH.registerTree('api6a5k',{
  svg:'assets/tree-api6a5k.svg',
  valves:['lmv','ssv','pwv','kwv','swab','av','bv'],
  wheels:{lmv:'0 -62.7',ssv:'0 -82.62',swab:'0 -113.04',pwv:'21.72 -111.77',kwv:'-15.42 -111.77',av:'-18.92 -43.14',bv:'-19.42 -21.94'},
  gateOff:{lmv:[0,-2.9],ssv:[0,-2.9],swab:[3.47,0],pwv:[0,-2.9],kwv:[0,-2.9],av:[0,-2.9],bv:[0,-2.9]},
  paths:[
    {pts:[[0,40],[0,-62.7],[0,-82.62],[0,-97.33],[0,-113.04]],count:16,gates:[
      {at:1,when:()=>WH.S.valves.lmv},
      {at:2,when:()=>WH.S.valves.lmv&&WH.S.valves.ssv},
      {at:4,when:()=>WH.S.valves.lmv&&WH.S.valves.ssv&&WH.S.valves.swab}]},
    {pts:[[0,-113.04],[0,-131]],count:5,gates:[{at:0,when:()=>WH.S.valves.lmv&&WH.S.valves.ssv&&WH.S.valves.swab}]},
    {pts:[[0,-97.33],[21.72,-97.33],[35.3,-97.33],[35.3,-76.8],[72,-76.8]],count:12,gates:[
      {at:1,when:()=>WH.S.valves.lmv&&WH.S.valves.ssv&&WH.S.valves.pwv},
      {at:2,when:()=>WH.S.valves.lmv&&WH.S.valves.ssv&&WH.S.valves.pwv&&WH.S.choke>0}]},
    {pts:[[-15.42,-97.33],[-24.84,-97.33]],count:4,gates:[{at:0,when:()=>WH.S.valves.kwv}]}
  ]
});
