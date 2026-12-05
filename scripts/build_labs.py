"""6–12-р ангийн сэдэв бүрт нэг симуляци: labs/simulations.json үүсгэнэ.

Бүх симуляци нэг хөдөлгүүр (labs/lab.html; ахлах ангийн загварууд labs/senior.js) ашиглана; сэдэв бүр ямар загвар,
горим авахыг доорх хүснэгтэд заана. Мөр бүр: "загвар[:горим[:туг...]]".
Хичээл нэмэгдвэл энд мөр нэмээд дахин ажиллуулна:  python scripts/build_labs.py
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "labs" / "simulations.json"

MAP = {
    "6": [
        # I Бүхэл тоо, хуваагдах чанар
        "compare addsub muldiv divisible gcdlcm:gcd gcdlcm:lcm primes power:square logic venn",
        # II Бутархай
        "compare:dec round decimals:addsub decimals:int decimals:dec smart fraction:reduce fraction:addsub fraction:mul fraction:div percent",
        "ratio:share ratio:equal ratio:direct",
        "counting chance:marbles",
        "algebra:value algebra:like algebra:expand balance",
        "sequence:figure sequence:pattern graph:machine coords:point graph:slope",
        "angles:segment angles:lines angles:draw angles:adjacent triangle:sas triangle:sum polygon:sum triangle:inequality polygon:diagonals polygon:quad circle:measure solids:euler",
        "transform:translate transform:axis transform:central triangle:sss",
        "clock units:metric gauge",
        "units:area area:rect area:relation solids:surface solids:volume",
        "stats:tally stats:pie",
        "stats:average stats:pie",
    ],
    "7": [
        "compare addsub muldiv power:cube primes:factor gcdlcm",
        "power:ten round smart fraction:reduce fraction:addsub fraction:muldiv fraction:convert motion motion:work percent percent:change",
        "ratio:equal ratio:direct",
        "chance:complement chance:fair",
        "algebra:like algebra:exponent algebra:monomial algebra:expand balance",
        "sequence:pattern sequence graph:linear graph:linear",
        "angles:transversal triangle:exterior polygon:quadsum polygon:quad triangle:sss triangle:inequality",
        "coords:mid transform:rotate transform:twice transform:rotate2",
        "units:mongol units:areavolume area area:trapezoid circle:measure solids:pyramid solids:box",
        "stats stats:histogram stats:pie stats:average stats:average chance:coin",
    ],
    "8": [
        "root:recur fraction:muldiv power:natural power:ten:negative",
        "percent:mix ratio:scale ratio:inverse",
        "venn venn:chance chance:marbles",
        "algebra:monomial algebra:identity algebra:factor algebra:rational balance:rational graph:system inequality",
        "sequence:pattern sequence graph:linear graph:slope graph:system graph:inverse graph:ax2",
        "polygon:sum triangle:median triangle:pythagoras circle:line circle polygon:regular triangle:similar",
        "transform:homothety triangle:similar transform:axis coords:distance solids:symmetry angles:bearing",
        "units:length motion circle:measure solids:prismcyl triangle:similar",
        "stats:tally stats:histogram stats:stem stats:average stats:pie",
    ],
    "9": [
        "root root:simplify power:ten:standard round",
        "percent:change ratio:share",
        "chance:compound",
        "algebra:identity algebra:rational graph:system inequality:system graph:roots balance:rational",
        "sequence graph:system graph:quadratic graph:slope",
        "triangle:median triangle:trig circle:chord triangle:thales",
        "transform:axis transform:mixed vector angles:bearing",
        "units:speed clock:zones motion:vt area:composite solids:pyramid solids:similar",
        "stats:tally stats:pie stats:scatter stats:average",
    ],
    "10": [
        "sets:list sets:interval sets:union",
        "num:negpow num:nroot num:ratexp num:stdop smart",
        "expr:conjugate algebra:factor algebra:rational expr:fracsum",
        "coords:distance graph:slope geo:twopoint geo:circleeq",
        "func:domain graph:quadratic graph:inverse func:power func:exp calc:secant",
        "inequality:system graph:roots eq:biquadratic eq:region eq:exponential",
        "circle geo:incircle geo:chords geo:locus",
        "trig:obtuse trig:cosine trig:area",
        "vector vec:length vec:ops vec:dot",
        "matrix:info matrix:add matrix:multiply matrix:identity matrix:det matrix:inverse",
        "matrix:transform transform:central transform:axis transform:rotate transform:translate transform:homothety",
        "data:grouped data:density data:quartile data:cumulative stats:scatter",
        "comb:factorial comb",
        "venn:chance chance:compound",
        "measure:sector measure:round measure:section",
    ],
    "11": [
        "graph:roots eq:quadineq eq:quadgraph",
        "eq:linepar eq:cramer",
        "func:table func:power func:injective func:compose func:inverse func:monotonic func:parity",
        "sequence:pattern sequence prog",
        "geo:perp space:point space:distance",
        "trig:circle trig:special trig:identity",
        "space:vector space:operations space:coords space:dot",
        "calc:secant calc:secant calc:power calc:poly calc:chain calc:tangent calc:motion calc:extremum calc:sketch",
        "integ:family integ:power integ:linear integ:sum integ:through integ:riemann integ:between",
        "data:quartile data:grouped data:std",
    ],
    "12": [
        "absval:modulus absval:equation absval:inequality",
        "polyn:basics polyn:division polyn:bezout polyn:partial",
        "logs:definition logs:laws eq:exponential logs:function logs:natural func:hyperbola logs:wave",
        "calc:exp calc:ln calc:sin calc:product calc:quotient calc:tan calc:sinchain",
        "integ:elementary integ:rational integ:logarithmic integ:trapezoid integ:substitution",
        "prob:discrete prob:mean prob:variance",
        "cplx:number cplx:add cplx:multiply cplx:equality cplx:divide cplx:conjugate cplx:quadratic cplx:polar",
    ],
}

DESCRIPTIONS = {
    "compare": "Тоон шулуун дээр хоёр тоог байрлуулж жиш.",
    "addsub": "Тоон шулуун дээр алхаж нэмэх, хасахыг ажигла.",
    "muldiv": "Тэмдгийн дүрмийг нүдэн загвараар ажигла.",
    "divisible": "Тоог бүлэглэж үлдэгдэл, хуваагдах шинжийг шалга.",
    "gcdlcm": "Хуваагч, хуваагдагчдыг жагсааж харьцуул.",
    "primes": "Тэгш өнцөгт байгуулж тоог задал.",
    "power": "Зэрэг, язгуурыг загвараар хөдөлгөж үз.",
    "logic": "Тоог сольж хэллэг үнэн эсвэл худал болохыг шалга.",
    "venn": "Венийн диаграмм дээр олонлогийн үйлдлийг ажигла.",
    "root": "Язгуур, үет бутархайг тоон загвараар судал.",
    "round": "Тоон шулуун дээр тоймлолтыг ажигла.",
    "decimals": "Аравтын бутархайн үйлдлийг зурвасаар харьцуул.",
    "smart": "Талбайн загвараар хуваарилах хуулийг ашиглан амаар бод.",
    "fraction": "Бутархайн зурвас, талбайн загвараар үйлдэл хий.",
    "percent": "Процентыг нүдэн болон баганан загвараар бод.",
    "ratio": "Харьцаа, пропорцын хамаарлыг гулсуураар өөрчил.",
    "counting": "Бүх боломжит хослолыг зургаар тоол.",
    "chance": "Туршилт хийж онолын магадлалтай харьцуул.",
    "algebra": "Алгебрын илэрхийллийг талбай, хавтангийн загвараар задал.",
    "balance": "Жингийн загвараар тэгшитгэл бод.",
    "inequality": "Тэнцэтгэл бишийн шийдийг тоон шулуун дээр хар.",
    "sequence": "Дарааллын гишүүд хэрхэн өсөхийг ажигла.",
    "coords": "Координатын хавтгай дээр цэгүүдийг хөдөлгө.",
    "graph": "Коэффициентыг өөрчилж график хэрхэн хувирахыг ажигла.",
    "angles": "Шулуун, өнцгийг эргүүлж чанарыг нь нээ.",
    "triangle": "Гурвалжны талууд, өнцгийг өөрчилж чанарыг шалга.",
    "polygon": "Олон өнцөгтийн талын тоо, хэлбэрийг өөрчил.",
    "circle": "Тойргийн радиус, өнцөг, шулууныг өөрчилж судал.",
    "solids": "Биетийн хэмжээсийг өөрчилж гадаргуу, эзлэхүүнийг ажигла.",
    "transform": "Дүрсийг хувиргаж дүрийнх нь координатыг ажигла.",
    "vector": "Векторуудыг нэмж урт, координатыг ажигла.",
    "clock": "Цагийн зүүгээр хугацаа, цагийн бүсийг тооцоол.",
    "units": "Хэмжих нэгжүүдийг хооронд нь хөрвүүл.",
    "gauge": "Хуваарийн утгыг олж багажийн заалтыг унш.",
    "area": "Дүрсийн хэмжээг өөрчилж талбайг тооцоол.",
    "motion": "Хөдөлгөөн, ажлын хамаарлыг график, зурвасаар ажигла.",
    "stats": "Өгөгдлийг өөрчилж диаграмм, үзүүлэлтийг унш.",
    "sets": "Олонлог, тоон завсрыг гулсуураар өөрчилж ажигла.",
    "num": "Зэрэг, язгуур, стандарт хэлбэрийг тоогоор туршиж үз.",
    "expr": "Алгебрын илэрхийллийн хувиргалтыг алхмаар ажигла.",
    "geo": "Координат, тойргийн байгуулалтыг өөрчилж судал.",
    "func": "Функцийн графикийг параметрээр нь хувиргаж чанарыг нь ол.",
    "eq": "Тэгшитгэл, тэнцэтгэл бишийн шийдийг графикаас хар.",
    "trig": "Нэгж тойрог, гурвалжин дээр тригонометрийг ажигла.",
    "vec": "Хавтгайн векторуудыг өөрчилж урт, өнцгийг ол.",
    "space": "Огторгуйн цэг, векторыг координатаар нь судал.",
    "matrix": "Матрицын элементийг өөрчилж үйлдлийн үр дүнг хар.",
    "data": "Өгөгдлийг өөрчилж статистик үзүүлэлтийг ажигла.",
    "comb": "Сэлгэмэл, хэсэглэлийг зургаар тоол.",
    "measure": "Тойрог, биетийн хэмжээсийг өөрчилж тооцоол.",
    "prog": "Геометр прогресс хэрхэн өсөхийг ажигла.",
    "calc": "Шүргэгчийг хөдөлгөж уламжлалыг ажигла.",
    "integ": "Муруйн доорх талбайгаар интегралыг ажигла.",
    "absval": "Модулийг тоон шулуун, графикаар ажигла.",
    "polyn": "Олон гишүүнтийн язгуур, хуваалтыг судал.",
    "logs": "Логарифм, тригонометр функцийг графикаар ажигла.",
    "prob": "Бином тархалтын диаграмм, үзүүлэлтийг ажигла.",
    "cplx": "Комплекс тоог хавтгай дээр дүрсэлж үйлдэл хий.",
}


def load_lessons(grade):
    name = "lessons.json" if grade == "12" else f"lessons_{grade}.json"
    return json.loads((ROOT / "data" / name).read_text(encoding="utf-8"))["lessons"]


def parse(spec):
    engine, *rest = spec.split(":")
    config = {"engine": engine}
    if rest:
        config["mode"] = rest[0]
    for flag in rest[1:]:
        config[flag] = True
    if flag_mode := config.get("mode"):
        # зарим горим нь загварын тугийн үүрэг гүйцэтгэнэ
        if flag_mode in ("dec", "chance", "system") and engine in ("compare", "venn", "inequality"):
            config[flag_mode] = True
    return config


def build():
    records = []
    for grade, rows in MAP.items():
        specs = [spec for row in rows for spec in row.split()]
        lessons = load_lessons(grade)
        if len(specs) != len(lessons):
            sys.exit(f"{grade}-р анги: {len(lessons)} хичээл, {len(specs)} загвар")
        for lesson, spec in zip(lessons, specs):
            config = parse(spec)
            config["title"] = lesson["topic"]
            records.append({
                "id": f"builtin-lab-{lesson['id']}",
                "grade": grade,
                "topic": lesson["topic"],
                "title": f"Лаборатори: {lesson['topic']}",
                "description": DESCRIPTIONS[config["engine"]],
                "filename": "lab.html",
                "config": config,
            })
    OUTPUT.write_text(
        "[\n" + ",\n".join(json.dumps(record, ensure_ascii=False) for record in records) + "\n]\n",
        encoding="utf-8",
        newline="\n",
    )
    return records


if __name__ == "__main__":
    print(f"{len(build())} симуляци: {OUTPUT}")
