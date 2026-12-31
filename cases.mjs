// Constructed survey exercises. Times are integer microseconds.
export const demo={side:128,depth:10,speed:[338,342],drop:0,stations:[
  [3200,1600,150176,152177],[4800,6400,56058,58059],[3200,11200,150176,152177]
]}
function simulate(sites,source,speed,radius,epoch=0){
  return sites.map(([x,y])=>{
    const t=epoch+Math.hypot(x-source[0],y-source[1])*10000/speed
    return [x,y,Math.floor(t-radius),Math.ceil(t+radius)]
  })
}
const sites=[[1200,2300],[4000,10800],[10500,11000],[11100,1200],[7000,2700],[9600,8500]]
export const grove={side:128,depth:9,speed:[333,350],drop:0,
  stations:simulate(sites,[6780,6120],343,2500,17000)}
export const fault=structuredClone(grove)
fault.drop=1
fault.stations[3][2]+=27000
fault.stations[3][3]+=27000
export const blocked={...fault,drop:0}

// Relative delays from one event, ascr lightfooti row 30, with assumed timing margins.
// See REPORT.md for the data source, transformations and the sensitivity sweep.
export const field={side:32,speed:[330,350],drop:0,depth:10,stations:[
  [1400,1400,-500,500],[1914,1174,16416,17417],[2030,1628,18916,19917],
  [1823,1919,16166,17167],[1374,2011,9166,10167],[1064,1837,666,1667]
]}
