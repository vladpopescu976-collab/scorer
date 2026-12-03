import SwiftUI

/// Săptămâna la un loc, ca într-un calendar de desktop: zilele pe coloane,
/// orele pe rânduri. O rezervare de trei ore e un singur bloc înalt cât trei
/// ore, nu trei celule identice una sub alta.
struct CalendarView: View {
    @State private var terenuri: [Teren] = []
    @State private var rezervari: [Rezervare] = []
    @State private var blocari: [Blocare] = []
    @State private var seIncarca = true

    @State private var terenAles: Teren?
    /// „Toate terenurile”: rezervările tuturor terenelor (din sportul ales)
    /// în același calendar, fiecare cu numele terenului pe ea.
    @State private var vedeToate = false
    @State private var primaIncarcare = true
    @State private var sportAles: Sport?
    @State private var mod = Mod.zi
    @State private var ziAleasa = Calendar.current.startOfDay(for: Date())
    @State private var inceputSaptamana = CalendarView.startulSaptamanii(Date())
    @State private var evenimentAles: Eveniment?
    @State private var celulaLibera: CelulaLibera?
    @State private var arataBlocare = false
    /// Perioada încărcată de pe server. Calendarul cere doar zilele din jurul
    /// celor afișate, nu tot istoricul; la navigare în afara ei, reîncarcă.
    @State private var fereastra: (de: Date, pana: Date)?
    /// Telefonul ținut orizontal: rămâne doar calendarul, pe tot ecranul.
    @Environment(\.verticalSizeClass) private var clasaVerticala
    private var peOrizontala: Bool { clasaVerticala == .compact }

    /// Săptămâna întreagă are șapte coloane de ~45pt pe un telefon, în care
    /// o rezervare de o oră încape doar ca o iconiță. Pe zi, același bloc are
    /// toată lățimea ecranului și poate scrie clar de la cât până la cât ține.
    enum Mod: String, CaseIterable {
        case zi = "Zi"
        case saptamana = "Săptămână"
    }

    /// Lățimea ecranului: pe iPad (și pe telefonul mare ținut orizontal)
    /// coloanele zilelor sunt de trei-patru ori mai late decât pe telefon.
    @Environment(\.horizontalSizeClass) private var clasaOrizontala
    /// Ecran lat: iPad sau telefon ținut orizontal. Aici blocurile au loc
    /// de text citibil (ora, clientul, terenul), nu doar de o iconiță.
    private var lat: Bool { clasaOrizontala == .regular || peOrizontala }
    /// iPad: are și înălțime, deci orele pot fi mai înalte.
    private var tableta: Bool { clasaOrizontala == .regular && !peOrizontala }

    private var latimeOre: CGFloat { lat ? 50 : 34 }
    private var inaltimeOra: CGFloat { tableta ? 60 : 54 }
    private var inaltimeOraZi: CGFloat { tableta ? 72 : 62 }

    private var zile: [Date] {
        (0..<7).compactMap { Calendar.current.date(byAdding: .day, value: $0, to: inceputSaptamana) }
    }

    /// Terenele ale căror rezervări se văd acum.
    private var terenuriAfisate: [Teren] {
        if vedeToate { return terenuriFiltrate }
        return terenAles.map { [$0] } ?? []
    }

    /// Orele grilei: de la cea mai devreme deschidere la cea mai târzie închidere.
    private var ore: [Int] {
        guard let deschidere = terenuriAfisate.map(\.oraDeschidere).min(),
              let inchidere = terenuriAfisate.map(\.oraInchidere).max(),
              inchidere > deschidere
        else { return Array(8..<22) }
        return Array(deschidere..<inchidere)
    }

    /// Fiecare teren afișat are coloana lui, mereu în aceeași ordine (după nume,
    /// „Teren 5+1” înaintea lui „Teren 7+1”), în fiecare zi și în ambele
    /// vizualizări. Înainte, blocurile se așezau după cine începea primul, iar
    /// același teren apărea când în stânga, când în dreapta.
    private var coloaneTeren: [Teren] {
        terenuriAfisate.sorted { $0.nume.localizedStandardCompare($1.nume) == .orderedAscending }
    }

    /// Se văd mai multe terenuri odată, deci calendarul se împarte pe coloane.
    private var peTerenuri: Bool { coloaneTeren.count > 1 }

    /// Numele terenului fără baza din față: „Juniorul BT — Teren 7+1” devine
    /// „Teren 7+1”. Baza e aceeași pentru toate coloanele.
    private func numeColoana(_ teren: Teren) -> String {
        let parte = teren.nume.components(separatedBy: " — ").last ?? teren.nume
        return parte.trimmingCharacters(in: .whitespaces).isEmpty ? teren.nume : parte
    }

    /// Și mai scurt, pentru coloanele înguste: „Teren 7+1” devine „7+1”.
    private func numeColoanaScurt(_ teren: Teren) -> String {
        let nume = numeColoana(teren)
        let fara = nume.replacingOccurrences(of: "Teren ", with: "", options: [.caseInsensitive, .anchored])
        return fara.isEmpty ? nume : fara
    }

    /// Coloanele alternează nuanța, ca terenurile să se despartă dintr-o privire.
    private func fundalColoana(_ index: Int) -> Color {
        index.isMultiple(of: 2) ? Tema.fisa : Tema.accent.opacity(0.07)
    }

    /// Ora e în programul terenului.
    private func deschis(_ teren: Teren, _ ora: Int) -> Bool {
        ora >= teren.oraDeschidere && ora < teren.oraInchidere
    }

    /// Primul teren afișat care e deschis și liber la ora asta, pentru „ocupă ora”.
    private func terenLiber(_ zi: Date, _ ora: Int) -> Teren? {
        terenuriAfisate.first { teren in
            ora >= teren.oraDeschidere && ora < teren.oraInchidere
                && !evenimente(zi).contains { $0.terenId == teren.id && ora >= $0.oraStart && ora < $0.oraStart + $0.durataOre }
        }
    }

    var body: some View {
        ZStack {
            Tema.fundal.ignoresSafeArea()

            if seIncarca {
                ProgressView().controlSize(.large)
            } else if terenuri.isEmpty {
                StareGoala(
                    simbol: "sportscourt",
                    titlu: "Niciun teren",
                    detaliu: "Adaugă un teren ca să vezi calendarul."
                )
            } else {
                let calendar = VStack(spacing: 0) {
                    // Pe orizontală dispar banda verde și legenda: tot ecranul e calendar.
                    if !peOrizontala {
                        if tableta { antetTableta } else { antetVerde }
                        legenda
                            .padding(.top, 12)
                    }
                    if mod == .zi {
                        agendaZilei
                    } else {
                        antetZile
                            .padding(.top, peOrizontala ? 6 : 0)
                        grila
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)

                if peOrizontala {
                    calendar
                } else {
                    calendar.butonPlutitor("Blochează ore", simbol: "lock.fill") { arataBlocare = true }
                }
            }
        }
        .navigationTitle("Calendar")
        .navigationBarTitleDisplayMode(.inline)
        .faraTitluSus()
        // Pe orizontală se ascund și bara de sus, și cea cu tab-uri.
        .toolbar(peOrizontala ? .hidden : .automatic, for: .navigationBar)
        .toolbar(peOrizontala ? .hidden : .visible, for: .tabBar)
        .animation(.easeInOut(duration: 0.25), value: peOrizontala)
        // Navigarea în afara perioadei încărcate cere zilele noi de pe server.
        .onChange(of: inceputSaptamana) { if !fereastraAcopera { Task { await incarca() } } }
        .onChange(of: ziAleasa) { if !fereastraAcopera { Task { await incarca() } } }
        .onChange(of: mod) { if !fereastraAcopera { Task { await incarca() } } }
        .task {
            await incarca()
            #if DEBUG
            // Deschide o anumită zi („2026-08-19”), pentru verificări automate.
            if let text = ProcessInfo.processInfo.environment["SCORER_ZI"],
               let data = Self.dinText(text) {
                ziAleasa = data
                inceputSaptamana = Self.startulSaptamanii(data)
            }
            if ProcessInfo.processInfo.environment["SCORER_MOD"] == "saptamana" {
                mod = .saptamana
            }
            // Alege un sport („TENNIS”), ca să se poată verifica automat că
            // lista de terenuri de dedesubt se restrânge.
            if let text = ProcessInfo.processInfo.environment["SCORER_SPORT"],
               let sport = Sport(rawValue: text) {
                alegeSport(sport)
            }
            #endif
        }
        .sheet(item: $evenimentAles) { eveniment in
            NavigationStack {
                DetaliuEveniment(
                    eveniment: eveniment,
                    teren: terenuri.first { $0.id == eveniment.terenId } ?? terenAles,
                    reincarca: { Task { await incarca() } }
                )
            }
            .presentationDetents([.height(460), .large])
        }
        .sheet(isPresented: $arataBlocare) {
            NavigationStack {
                BlocheazaOreView(
                    terenuri: terenuri,
                    terenInitial: terenAles,
                    ziInitiala: mod == .zi ? ziAleasa : inceputSaptamana,
                    reincarca: { Task { await incarca() } }
                )
            }
            .presentationDetents([.large])
        }
        .sheet(item: $celulaLibera) { celula in
            NavigationStack {
                IntervalNou(
                    teren: terenuri.first { $0.id == celula.terenId } ?? terenAles,
                    zi: celula.zi,
                    ora: celula.ora,
                    maximOre: maximOreLibere(celula.zi, de: celula.ora, teren: celula.terenId),
                    reincarca: { Task { await incarca() } }
                )
            }
            .presentationDetents([.height(400), .large])
        }
    }

    // MARK: - Antet

    /// Banda verde de sus: ziua aleasă ca titlu, terenul, modul și zilele, ca
    /// restul aplicației. Calendarul propriu-zis rămâne dedesubt, pe alb.
    private var antetVerde: some View {
        VStack(alignment: .leading, spacing: 14) {
            VStack(alignment: .leading, spacing: 4) {
                Text("Calendar")
                    .font(.caption.weight(.medium))
                    .opacity(0.6)
                    .lineLimit(1)
                titluZi
                    .tracking(-0.6)
                    .contentTransition(.numericText())
            }
            .padding(.horizontal, 18)

            if terenuri.count > 1 { selectorTeren }
            comutatorMod
            if mod == .zi { selectorZile } else { navigatorSaptamana }
        }
        .foregroundStyle(Tema.creta)
        .padding(.top, -URCARE_ANTET)
        .padding(.bottom, 14)
        .background { FundalVerde() }
    }

    /// Pe iPad, același antet în două rânduri în loc de cinci: titlul sus;
    /// terenul, Zi/Săptămână și săptămâna dedesubt. Pe orizontală,
    /// antetul obișnuit lua jumătate din înălțime și se vedeau doar opt ore.
    private var antetTableta: some View {
        VStack(alignment: .leading, spacing: 12) {
            // Primul rând urcă sub bara de navigare, care preia atingerile:
            // aici stă doar titlul, nimic de apăsat.
            VStack(alignment: .leading, spacing: 4) {
                Text("Calendar")
                    .font(.caption.weight(.medium))
                    .opacity(0.6)
                    .lineLimit(1)
                titluZi
                    .tracking(-0.6)
                    .contentTransition(.numericText())
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
            }
            .padding(.horizontal, 18)

            HStack(spacing: 0) {
                if terenuri.count > 1 { selectorTeren.frame(maxWidth: 420) }
                comutatorMod
                    .frame(width: 260)
                Spacer(minLength: 0)
                if mod == .saptamana {
                    navigatorSaptamana
                        .frame(maxWidth: 320)
                }
            }
            if mod == .zi { selectorZile }
        }
        .foregroundStyle(Tema.creta)
        .padding(.top, -URCARE_ANTET)
        .padding(.bottom, 14)
        .background { FundalVerde() }
    }

    private var titluZi: Text {
        if mod == .zi {
            let azi = Calendar.current.isDateInToday(ziAleasa)
            let zi = azi ? "Azi" : ziAleasa.formatted(.dateTime.weekday(.wide).locale(.aplicatie)).capitalized
            return Text("\(zi), \(ziAleasa.numarZi)").font(.system(size: 26, weight: .semibold))
                + Text(" " + ziAleasa.formatted(.dateTime.month(.wide).locale(.aplicatie)))
                    .font(.system(size: 24, weight: .regular, design: .serif).italic())
                    .foregroundStyle(Tema.creta.opacity(0.6))
        }
        return Text("Săptămâna").font(.system(size: 26, weight: .semibold))
            + Text(" " + intervalSaptamana).font(.system(size: 21, weight: .regular, design: .serif).italic())
                .foregroundStyle(Tema.creta.opacity(0.6))
    }

    /// Sporturile pe care proprietarul chiar le are, in ordinea obisnuita.
    private var sporturiProprii: [Sport] {
        let existente = Set(terenuri.map(\.sport))
        return Sport.allCases.filter { existente.contains($0) }
    }

    private var terenuriFiltrate: [Teren] {
        guard let sportAles else { return terenuri }
        return terenuri.filter { $0.sport == sportAles }
    }

    /// Sportul și terenul, ca două meniuri simple unul lângă altul. Înainte
    /// erau două benzi lungi de butoane prin care trebuia căutat numele potrivit.
    private var selectorTeren: some View {
        HStack(spacing: 10) {
            if sporturiProprii.count > 1 {
                Menu {
                    Button { alegeSport(nil) } label: {
                        if sportAles == nil { Label("Toate sporturile", systemImage: "checkmark") } else { Text("Toate sporturile") }
                    }
                    ForEach(sporturiProprii, id: \.self) { sport in
                        let text = "\(sport.eticheta) (\(terenuri.filter { $0.sport == sport }.count))"
                        Button { alegeSport(sport) } label: {
                            if sportAles == sport { Label(text, systemImage: "checkmark") } else { Text(text) }
                        }
                    }
                } label: {
                    capsulaMeniu(simbol: sportAles?.simbol ?? "square.grid.2x2", text: sportAles?.eticheta ?? "Toate", intinde: false)
                }
            }

            if terenuriFiltrate.count > 1 {
                Menu {
                    Button {
                        withAnimation(.snappy) { vedeToate = true }
                    } label: {
                        if vedeToate { Label("Toate terenurile", systemImage: "checkmark") } else { Text("Toate terenurile") }
                    }
                    Divider()
                    ForEach(terenuriFiltrate) { teren in
                        Button {
                            withAnimation(.snappy) {
                                terenAles = teren
                                vedeToate = false
                            }
                        } label: {
                            if !vedeToate && terenAles?.id == teren.id { Label(teren.nume, systemImage: "checkmark") } else { Text(teren.nume) }
                        }
                    }
                } label: {
                    capsulaMeniu(
                        simbol: "sportscourt",
                        text: vedeToate ? "Toate terenurile" : (terenAles?.nume ?? "Alege terenul"),
                        intinde: true
                    )
                }
            }
        }
        .padding(.horizontal, 14)
    }

    /// Un buton-meniu pe verde: iconița, alegerea de acum și săgeata în jos.
    /// Sportul ia cât îi trebuie; terenul, restul rândului, ca numele să încapă.
    private func capsulaMeniu(simbol: String, text: String, intinde: Bool) -> some View {
        HStack(spacing: 6) {
            Image(systemName: simbol).font(.caption.weight(.semibold)).opacity(0.8)
            Text(text).font(.footnote.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.85)
            if intinde { Spacer(minLength: 2) }
            Image(systemName: "chevron.down").font(.system(size: 9, weight: .bold)).opacity(0.6)
        }
        .foregroundStyle(Tema.creta)
        .padding(.horizontal, 13)
        .padding(.vertical, 10)
        .frame(maxWidth: intinde ? .infinity : nil)
        .fixedSize(horizontal: !intinde, vertical: false)
        .background(.white.opacity(0.09), in: .capsule)
        .overlay { Capsule().strokeBorder(.white.opacity(0.14)) }
        .contentShape(.capsule)
    }

    /// La schimbarea sportului, terenul ales trebuie sa fie unul din sportul
    /// acela — altfel calendarul ar arata in continuare un teren care nu mai e
    /// in lista de dedesubt.
    private func alegeSport(_ sport: Sport?) {
        withAnimation(.snappy) {
            sportAles = sport
            if let sport, terenAles?.sport != sport {
                terenAles = terenuri.first { $0.sport == sport }
            }
        }
    }

    private var comutatorMod: some View {
        HStack(spacing: 4) {
            ForEach(Mod.allCases, id: \.self) { m in
                Button {
                    withAnimation(.snappy) { mod = m }
                } label: {
                    Text(m.rawValue)
                        .font(.footnote.weight(.semibold))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 8)
                        .background(mod == m ? Tema.creta : .clear, in: .capsule)
                        .foregroundStyle(mod == m ? Color(red: 0.043, green: 0.165, blue: 0.11) : Tema.creta.opacity(0.7))
                }
                .buttonStyle(.plain)
            }
        }
        .padding(4)
        .background(.white.opacity(0.08), in: .capsule)
        .overlay { Capsule().strokeBorder(.white.opacity(0.12)) }
        .padding(.horizontal, 14)
        .sensoryFeedback(.selection, trigger: mod)
    }

    private var navigatorSaptamana: some View {
        HStack(spacing: 4) {
            Button { muta(-1) } label: {
                Image(systemName: "chevron.left").frame(width: 32, height: 30)
            }
            Spacer()
            VStack(spacing: 0) {
                Text(intervalSaptamana).font(.subheadline.weight(.semibold))
                if !esteSaptamanaCurenta {
                    Button("Săptămâna curentă") {
                        withAnimation(.snappy) { inceputSaptamana = Self.startulSaptamanii(Date()) }
                    }
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(Tema.accentDeschis)
                }
            }
            Spacer()
            Button { muta(1) } label: {
                Image(systemName: "chevron.right").frame(width: 32, height: 30)
            }
        }
        .foregroundStyle(Tema.creta)
        .padding(.horizontal, 14)
    }

    /// Ce înseamnă fiecare culoare din calendar. Fără rândul ăsta, verdele,
    /// albastrul și movul ar fi doar decor.
    private var legenda: some View {
        HStack(spacing: 14) {
            semn(Tema.intervalSite, "globe", "Site")
            semn(Tema.intervalTelefon, "phone.fill", "Telefon")
            semn(Tema.intervalPrivat, "lock.fill", "Privat")
            semn(Tema.intervalImpartire, "person.3.fill", "Split")
            semn(Tema.intervalDeConfirmat, "clock", "De confirmat")
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 14)
        .padding(.bottom, 8)
    }

    private func semn(_ culoare: Color, _ simbol: String, _ text: String) -> some View {
        HStack(spacing: 4) {
            Image(systemName: simbol)
                .font(.system(size: 7, weight: .bold))
                .foregroundStyle(.white)
                .frame(width: 14, height: 14)
                .background(culoare, in: .circle)
            Text(text).font(.caption2).foregroundStyle(.secondary)
        }
    }

    private var antetZile: some View {
        VStack(spacing: 0) {
        HStack(spacing: 3) {
            Color.clear.frame(width: latimeOre, height: 1)
            ForEach(zile, id: \.self) { zi in
                let azi = Calendar.current.isDateInToday(zi)
                Group {
                    if lat {
                        // Pe un rând, „LU 23”: coloana are loc, iar rândul mai
                        // jos lasă mai multă înălțime pentru ore.
                        HStack(alignment: .firstTextBaseline, spacing: 6) {
                            Text(zi.zileiPrescurtat.prefix(2).uppercased())
                                .font(.system(size: 12, weight: .semibold))
                            Text(zi.numarZi)
                                .font(.title3.weight(azi ? .bold : .semibold))
                        }
                    } else {
                        VStack(spacing: 1) {
                            Text(zi.zileiPrescurtat.prefix(2).uppercased())
                                .font(.system(size: 9, weight: .semibold))
                            Text(zi.numarZi)
                                .font(.footnote.weight(azi ? .bold : .medium))
                        }
                    }
                }
                .foregroundStyle(azi ? .white : .secondary)
                .frame(maxWidth: .infinity)
                .padding(.vertical, lat ? 6 : 4)
                .background(azi ? Tema.accent : .clear, in: .rect(cornerRadius: 7, style: .continuous))
            }
        }
        .padding(.horizontal, 10)
        .padding(.bottom, 6)
        if peTerenuri { antetTerenuriSaptamana }
        }
    }

    /// Sub fiecare zi, numele terenului din fiecare coloană, cu aceeași nuanță
    /// ca a coloanei de dedesubt.
    private var antetTerenuriSaptamana: some View {
        HStack(spacing: 3) {
            Color.clear.frame(width: latimeOre, height: 1)
            ForEach(zile, id: \.self) { _ in
                HStack(spacing: 0) {
                    ForEach(Array(coloaneTeren.enumerated()), id: \.element.id) { index, teren in
                        ViewThatFits(in: .horizontal) {
                            Text(numeColoana(teren)).padding(.horizontal, 3)
                            Text(numeColoanaScurt(teren)).padding(.horizontal, 1)
                        }
                        .font(.system(size: lat ? 10.5 : 8, weight: .semibold))
                        .lineLimit(1)
                        .minimumScaleFactor(0.6)
                        .foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 3)
                        .background(fundalColoana(index))
                    }
                }
                .clipShape(.rect(cornerRadius: 5, style: .continuous))
                .frame(maxWidth: .infinity)
            }
        }
        .padding(.horizontal, 10)
        .padding(.bottom, 2)
    }

    // MARK: - Grila

    private var grila: some View {
        ScrollView(.vertical, showsIndicators: false) {
            HStack(alignment: .top, spacing: 3) {
                coloanaOre
                ForEach(zile, id: \.self) { zi in
                    coloanaZi(zi)
                }
            }
            .padding(.horizontal, 10)
            .padding(.top, 6)
            .padding(.bottom, 100)
        }
    }

    private var coloanaOre: some View {
        VStack(spacing: 0) {
            ForEach(ore, id: \.self) { ora in
                // Pe ecran lat, ora întreagă („08:00”), ca în calendarele obișnuite.
                Text(String(format: lat ? "%02d:00" : "%02d", ora))
                    .font(.system(size: lat ? 12 : 10, weight: .medium).monospacedDigit())
                    .foregroundStyle(.secondary)
                    .frame(width: latimeOre, height: inaltimeOra, alignment: .top)
                    .offset(y: lat ? -7 : -5)
            }
        }
    }

    private func coloanaZi(_ zi: Date) -> some View {
        // Fundalul: o casetă goală pe fiecare oră, apăsabilă dacă e liberă.
        // Peste el, evenimentele desenate ca blocuri continue.
        // Cu mai multe terenuri, fiecare oră e împărțită în câte o casetă pe
        // teren: apăsarea ocupă ora exact pe terenul coloanei.
        VStack(spacing: 0) {
            ForEach(ore, id: \.self) { ora in
                HStack(spacing: 0) {
                    if coloaneTeren.isEmpty {
                        Button { deschideCelula(zi, ora) } label: { Rectangle().fill(Tema.fisa) }
                            .buttonStyle(.plain)
                    }
                    ForEach(Array(coloaneTeren.enumerated()), id: \.element.id) { index, teren in
                        let liber = deschis(teren, ora)
                        Button {
                            deschideCelula(zi, ora, teren: teren)
                        } label: {
                            Rectangle()
                                .fill(fundalColoana(index))
                                .overlay {
                                    // Ora în afara programului terenului: gri, neapăsabilă.
                                    if !liber { Rectangle().fill(.secondary.opacity(0.12)) }
                                }
                                .overlay(alignment: .leading) {
                                    if index > 0 {
                                        Rectangle().fill(.secondary.opacity(0.18)).frame(width: 0.5)
                                    }
                                }
                        }
                        .buttonStyle(.plain)
                        .disabled(!liber)
                    }
                }
                .frame(height: inaltimeOra - 2)
                .overlay(alignment: .top) {
                    Rectangle().fill(.secondary.opacity(0.10)).frame(height: 1)
                }
                .padding(.bottom, 2)
            }
        }
        .clipShape(.rect(cornerRadius: 10, style: .continuous))
        .overlay(alignment: .top) { blocuri(zi) }
        .overlay(alignment: .top) { liniaAcum(zi) }
        .frame(maxWidth: .infinity)
    }

    /// Fiecare rezervare sau blocare, ca un singur dreptunghi înalt cât durata ei.
    ///
    /// ZStack-ul explicit e obligatoriu: un `ForEach` pus direct într-un
    /// `overlay` formează un grup care își centrează copiii pe verticală, iar
    /// `alignment: .top` se aplică grupului, nu fiecărui bloc. Într-o zi cu
    /// două rezervări de lungimi diferite, cea mai scurtă era coborâtă cu
    /// jumătate din diferența de înălțime și apărea peste alte ore.
    private func blocuri(_ zi: Date) -> some View {
        let lista = evenimenteVizibile(zi)
        let locuri = asezare(lista)
        return GeometryReader { geo in
        ZStack(alignment: .topLeading) {
            ForEach(lista, id: \.eveniment.id) { eveniment, start, durata in
                let sus = CGFloat(start - (ore.first ?? 0)) * inaltimeOra
                let inaltime = max(CGFloat(durata) * inaltimeOra - 4, 22)
                let loc = locuri[eveniment.id] ?? Loc(x: 0, latime: 1)
                let felie = geo.size.width * loc.latime
                let ingust = loc.latime < 1

                Button {
                    evenimentAles = eveniment
                } label: {
                    Group {
                    if lat {
                        continutLat(eveniment, inaltime: inaltime, latime: felie)
                    } else {
                    VStack(alignment: .leading, spacing: 1) {
                        HStack(spacing: 2) {
                            Image(systemName: eveniment.simbol)
                                .font(.system(size: 8, weight: .bold))
                            Spacer(minLength: 0)
                        }
                        // Ora e primul lucru scris: într-o coloană de 45pt,
                        // numele clientului oricum nu încape întreg, dar
                        // intervalul da.
                        // Într-o bandă îngustă (două rezervări în aceeași oră)
                        // încape doar ora de început; „09–11” devenea „0…”.
                        Text(felie < 40 ? String(format: "%02d", eveniment.oraStart) : eveniment.intervalScurt)
                            .font(.system(size: 9, weight: .bold).monospacedDigit())
                            .minimumScaleFactor(0.8)
                            .lineLimit(1)
                        if inaltime > 62 && felie >= 40 {
                            Text(eveniment.titlu)
                                .font(.system(size: 8, weight: .medium))
                                .lineLimit(inaltime > 100 ? 3 : 2)
                                .multilineTextAlignment(.leading)
                                .minimumScaleFactor(0.85)
                        }
                        Spacer(minLength: 0)
                    }
                    .padding(.horizontal, 4)
                    .padding(.vertical, 4)
                    }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .frame(height: inaltime, alignment: .top)
                    .background(
                        eveniment.culoare.opacity(eveniment.opacitateFundal),
                        in: .rect(cornerRadius: 8, style: .continuous)
                    )
                    .overlay {
                        if eveniment.inAsteptare {
                            RoundedRectangle(cornerRadius: 8, style: .continuous)
                                .strokeBorder(
                                    .white.opacity(0.9),
                                    style: StrokeStyle(lineWidth: 1.5, dash: [3, 2])
                                )
                        }
                    }
                    .foregroundStyle(eveniment.textPeBloc)
                    .overlay(alignment: .leading) {
                        // Muchia mai închisă face blocul să se citească ca un tot.
                        Rectangle().fill(.white.opacity(0.35)).frame(width: 2)
                            .clipShape(.rect(cornerRadius: 1))
                            .padding(.vertical, 4)
                            .padding(.leading, 1)
                    }
                }
                .buttonStyle(.plain)
                .frame(width: max(felie - (ingust ? 2 : 0), 6))
                .offset(x: loc.x * geo.size.width + (ingust ? 1 : 0), y: sus)
            }
        }
        }
        // Grupul trebuie să ocupe toată înălțimea coloanei, altfel se
        // dimensionează după blocuri și se recentrează.
        .frame(height: CGFloat(ore.count) * inaltimeOra, alignment: .top)
    }

    /// Textul unui bloc pe ecran lat: iconița și intervalul pe un rând, apoi
    /// clientul pe câte rânduri încap, iar terenul, când se văd toate terenurile.
    private func continutLat(_ eveniment: Eveniment, inaltime: CGFloat, latime: CGFloat) -> some View {
        // ~15pt pe rând de text, după rândul cu ora și marginile.
        let randuri = max(1, min(4, Int((inaltime - 28) / 15)))
        let ingust = latime < 90
        return VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 4) {
                // Într-o bandă îngustă, intervalul are prioritate: culoarea
                // spune oricum de unde vine rezervarea.
                if !ingust {
                    Image(systemName: eveniment.simbol)
                        .font(.system(size: 9, weight: .bold))
                }
                Text(eveniment.intervalScurt)
                    .font(.system(size: 12, weight: .bold).monospacedDigit())
                    .lineLimit(1)
                    .minimumScaleFactor(0.75)
            }
            if inaltime >= 40, !eveniment.titlu.isEmpty {
                Text(ingust ? eveniment.titluScurt : eveniment.titlu)
                    .font(.system(size: 12, weight: .semibold))
                    .lineLimit(eveniment.teren != nil && randuri > 1 ? randuri - 1 : randuri)
                    .multilineTextAlignment(.leading)
                    .minimumScaleFactor(0.85)
            }
            // Cu terenurile pe coloane, terenul îl spune deja coloana.
            if let teren = eveniment.teren, randuri > 1, !peTerenuri {
                // „Juniorul BT — Teren 5+1” devine „Teren 5+1”: baza e aceeași
                // pe toate blocurile, doar terenul diferă.
                let scurt = teren.components(separatedBy: " — ").last ?? teren
                // Și mai scurt în banda îngustă: „Teren 7+1” devine „7+1”.
                Text(ingust ? (scurt.split(separator: " ").last.map(String.init) ?? scurt) : scurt)
                    .font(.system(size: 10.5, weight: .medium))
                    .opacity(0.8)
                    .lineLimit(1)
                    .minimumScaleFactor(0.85)
            }
            Spacer(minLength: 0)
        }
        .padding(.leading, 6)
        .padding(.trailing, 4)
        .padding(.vertical, 5)
    }

    /// Linia roșie cu ora curentă, ca în calendarele obișnuite.
    @ViewBuilder
    private func liniaAcum(_ zi: Date) -> some View {
        let acum = Date()
        if Calendar.current.isDate(zi, inSameDayAs: acum),
           let prima = ore.first, let ultima = ore.last {
            let oraAcum = Double(Calendar.current.component(.hour, from: acum))
                + Double(Calendar.current.component(.minute, from: acum)) / 60
            if oraAcum >= Double(prima) && oraAcum <= Double(ultima + 1) {
                Rectangle()
                    .fill(.red)
                    .frame(height: 1.5)
                    .overlay(alignment: .leading) {
                        Circle().fill(.red).frame(width: 5, height: 5).offset(x: -2)
                    }
                    .offset(y: CGFloat(oraAcum - Double(prima)) * inaltimeOra)
            }
        }
    }

    // MARK: - Ziua

    /// Două săptămâni înainte, cu un semn pentru zilele care au deja ceva.
    private var zileApropiate: [Date] {
        let calendar = Calendar.current
        let azi = calendar.startOfDay(for: Date())
        return (0..<14).compactMap { calendar.date(byAdding: .day, value: $0, to: azi) }
    }

    private var selectorZile: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(zileApropiate, id: \.self) { zi in
                    let aleasa = Calendar.current.isDate(zi, inSameDayAs: ziAleasa)
                    let cate = evenimenteVizibile(zi).count
                    Button {
                        withAnimation(.snappy) { ziAleasa = zi }
                    } label: {
                        VStack(spacing: 2) {
                            Text(zi.zileiPrescurtat.prefix(3).uppercased())
                                .font(.system(size: 9, weight: .semibold))
                            Text(zi.numarZi)
                                .font(.title3.weight(.semibold))
                            // Un punct pentru fiecare interval ocupat, până la
                            // trei — arată dintr-o privire cât de plină e ziua.
                            HStack(spacing: 2) {
                                ForEach(0..<3, id: \.self) { index in
                                    Circle()
                                        .fill(index < cate ? (aleasa ? Tema.accent : Tema.accentDeschis) : .clear)
                                        .frame(width: 4, height: 4)
                                }
                            }
                        }
                        .frame(width: 54, height: 70)
                        .background(aleasa ? Tema.creta : .white.opacity(0.07))
                        .foregroundStyle(aleasa ? Color(red: 0.043, green: 0.165, blue: 0.11) : Tema.creta)
                        .clipShape(.rect(cornerRadius: 14, style: .continuous))
                        .overlay {
                            if !aleasa {
                                RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(.white.opacity(0.1))
                            }
                        }
                    }
                    .apasabil()
                }
            }
            .padding(.horizontal, 14)
        }
    }

    private var agendaZilei: some View {
        ScrollView(.vertical, showsIndicators: false) {
            LazyVStack(alignment: .leading, spacing: 10, pinnedViews: .sectionHeaders) {
                rezumatZi

                Section {
                    ZStack(alignment: .topLeading) {
                        randuriLibere
                        blocuriZi
                    }
                    .overlay(alignment: .top) { liniaAcumZi }
                } header: {
                    if peTerenuri { antetTerenuriZi }
                }
            }
            .padding(.horizontal, 14)
            .padding(.top, 8)
            .padding(.bottom, 110)
        }
    }

    private var rezumatZi: some View {
        let deAzi = evenimenteVizibile(ziAleasa)
        let oreOcupate = deAzi.reduce(0) { $0 + $1.durata }
        return HStack(spacing: 10) {
            VStack(alignment: .leading, spacing: 2) {
                Text(ziAleasa.ziLunga.capitalized)
                    .font(.subheadline.weight(.semibold))
                Text(deAzi.isEmpty
                     ? "Nimic programat — ziua e liberă"
                     : "\(deAzi.count) \(deAzi.count == 1 ? "interval ocupat" : "intervale ocupate") · \(oreOcupate) \(oreOcupate == 1 ? "oră" : "ore")")
                    .font(.caption).foregroundStyle(.secondary)
            }
            Spacer()
            if !ore.isEmpty {
                HStack(spacing: 2) {
                    let ocupate = Set(deAzi.flatMap { $0.start..<($0.start + $0.durata) })
                    ForEach(ore, id: \.self) { ora in
                        Capsule()
                            .fill(ocupate.contains(ora) ? Tema.ocupat.opacity(0.75) : Tema.accent.opacity(0.30))
                            .frame(width: 3, height: 22)
                    }
                }
            }
        }
        .fisa(padding: 12)
    }

    /// Fundalul: câte un rând gol pe oră, apăsabil ca să adaugi ceva acolo.
    private var randuriLibere: some View {
        VStack(spacing: 0) {
            ForEach(ore, id: \.self) { ora in
                HStack(spacing: 10) {
                    Text(String(format: "%02d:00", ora))
                        .font(.caption.monospacedDigit())
                        .foregroundStyle(.secondary)
                        .frame(width: 44, alignment: .leading)

                    // O casetă pe teren, în coloana lui; apăsarea ocupă ora
                    // exact pe terenul acela.
                    HStack(spacing: 4) {
                        if coloaneTeren.isEmpty {
                            Button { deschideCelula(ziAleasa, ora) } label: { casetaLibera(index: 0, deschis: true) }
                                .buttonStyle(.plain)
                        }
                        ForEach(Array(coloaneTeren.enumerated()), id: \.element.id) { index, teren in
                            let liber = deschis(teren, ora)
                            Button {
                                deschideCelula(ziAleasa, ora, teren: teren)
                            } label: {
                                casetaLibera(index: index, deschis: liber)
                            }
                            .buttonStyle(.plain)
                            .disabled(!liber)
                        }
                    }
                }
                .frame(height: inaltimeOraZi)
            }
        }
    }

    private func casetaLibera(index: Int, deschis: Bool) -> some View {
        HStack {
            Text(deschis ? "Liber" : "Închis")
                .font(.caption)
                .foregroundStyle(.tertiary)
                .lineLimit(1)
            Spacer(minLength: 0)
            if deschis {
                Image(systemName: "plus")
                    .font(.system(size: 10, weight: .semibold))
                    .foregroundStyle(.tertiary)
            }
        }
        .padding(.horizontal, 12)
        .frame(maxWidth: .infinity)
        .frame(height: inaltimeOraZi - 6)
        .background(fundalColoana(index), in: .rect(cornerRadius: 12, style: .continuous))
        .overlay {
            if !deschis {
                RoundedRectangle(cornerRadius: 12, style: .continuous).fill(.secondary.opacity(0.10))
            }
        }
        .contentShape(.rect)
    }

    /// Numele terenurilor deasupra coloanelor din ziua aleasă; rămâne sus cât
    /// se derulează orele.
    private var antetTerenuriZi: some View {
        HStack(spacing: 4) {
            Color.clear.frame(width: 50, height: 1)
            ForEach(Array(coloaneTeren.enumerated()), id: \.element.id) { index, teren in
                ViewThatFits(in: .horizontal) {
                    Text(numeColoana(teren)).padding(.horizontal, 8)
                    Text(numeColoanaScurt(teren)).padding(.horizontal, 2)
                }
                .font(.footnote.weight(.semibold))
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 6)
                .background(fundalColoana(index), in: .capsule)
                .overlay { Capsule().strokeBorder(.secondary.opacity(0.12)) }
            }
        }
        .padding(.vertical, 6)
        .background(Tema.fundal)
    }

    /// Blocurile ocupate, desenate peste rânduri: unul singur, înalt cât
    /// durata lui, cu ora de început și cea de final scrise pe el.
    private var blocuriZi: some View {
        let lista = evenimenteVizibile(ziAleasa)
        let locuri = asezare(lista)
        return GeometryReader { geo in
            // Lăsăm loc pentru coloana cu ore, ca blocul să înceapă exact în
            // dreptul orei lui. Fiecare teren are coloana lui, ca rândurile de
            // dedesubt (separate prin 4pt); +4 pune marginile pe aceleași linii.
            let latime = max(geo.size.width - 54, 1) + 4
            ZStack(alignment: .topLeading) {
                ForEach(lista, id: \.eveniment.id) { eveniment, start, durata in
                    let sus = CGFloat(start - (ore.first ?? 0)) * inaltimeOraZi
                    let inaltime = CGFloat(durata) * inaltimeOraZi - 6
                    let loc = locuri[eveniment.id] ?? Loc(x: 0, latime: 1)

                    Button {
                        evenimentAles = eveniment
                    } label: {
                        BlocZi(eveniment: eveniment, inaltime: inaltime, peColoane: peTerenuri)
                            .frame(width: max(loc.latime * latime - 4, 10), height: inaltime)
                    }
                    .buttonStyle(.plain)
                    .offset(x: 54 + loc.x * latime, y: sus)
                }
            }
        }
        // Fără înălțimea întreagă, grupul se strânge pe blocuri și le mută.
        .frame(height: CGFloat(ore.count) * inaltimeOraZi, alignment: .top)
    }

    /// Locul unui bloc în coloana zilei, ca fracții din lățimea ei.
    struct Loc {
        let x: CGFloat
        let latime: CGFloat
    }

    /// Unde stă fiecare bloc. Cu mai multe terenuri, în coloana terenului lui;
    /// în coloana unui teren (sau cu un singur teren), intervalele care se
    /// suprapun stau unul lângă altul.
    private func asezare(_ lista: [(eveniment: Eveniment, start: Int, durata: Int)]) -> [String: Loc] {
        let coloane = coloaneTeren
        guard coloane.count > 1 else {
            return benzi(lista).mapValues { Loc(x: CGFloat($0.banda) / CGFloat($0.din), latime: 1 / CGFloat($0.din)) }
        }
        let n = CGFloat(coloane.count)
        var rezultat: [String: Loc] = [:]
        for (index, teren) in coloane.enumerated() {
            for (id, poz) in benzi(lista.filter { $0.eveniment.terenId == teren.id }) {
                rezultat[id] = Loc(
                    x: (CGFloat(index) + CGFloat(poz.banda) / CGFloat(poz.din)) / n,
                    latime: 1 / (n * CGFloat(poz.din))
                )
            }
        }
        return rezultat
    }

    /// Banda fiecărui interval și câte benzi are grupul lui: intervalele care se
    /// suprapun (pe terenuri diferite) stau unul lângă altul, nu unul peste altul.
    private func benzi(_ lista: [(eveniment: Eveniment, start: Int, durata: Int)]) -> [String: (banda: Int, din: Int)] {
        var rezultat: [String: (banda: Int, din: Int)] = [:]
        let sortate = lista.sorted { $0.start < $1.start || ($0.start == $1.start && $0.durata > $1.durata) }
        var grup: [(id: String, sfarsit: Int, banda: Int)] = []
        var sfarsitGrup = Int.min
        func inchideGrup() {
            let din = (grup.map(\.banda).max() ?? 0) + 1
            for g in grup { rezultat[g.id] = (g.banda, din) }
            grup = []
        }
        for e in sortate {
            if e.start >= sfarsitGrup {
                inchideGrup()
                sfarsitGrup = Int.min
            }
            let ocupate = Set(grup.filter { $0.sfarsit > e.start }.map(\.banda))
            var banda = 0
            while ocupate.contains(banda) { banda += 1 }
            grup.append((e.eveniment.id, e.start + e.durata, banda))
            sfarsitGrup = max(sfarsitGrup, e.start + e.durata)
        }
        inchideGrup()
        return rezultat
    }

    @ViewBuilder
    private var liniaAcumZi: some View {
        let acum = Date()
        if Calendar.current.isDate(ziAleasa, inSameDayAs: acum),
           let prima = ore.first, let ultima = ore.last {
            let oraAcum = Double(Calendar.current.component(.hour, from: acum))
                + Double(Calendar.current.component(.minute, from: acum)) / 60
            if oraAcum >= Double(prima) && oraAcum <= Double(ultima + 1) {
                HStack(spacing: 0) {
                    Color.clear.frame(width: 48, height: 1)
                    Rectangle().fill(.red).frame(height: 1.5)
                        .overlay(alignment: .leading) {
                            Circle().fill(.red).frame(width: 6, height: 6).offset(x: -3)
                        }
                }
                .offset(y: CGFloat(oraAcum - Double(prima)) * inaltimeOraZi)
                .allowsHitTesting(false)
            }
        }
    }

    // MARK: - Evenimente

    struct Eveniment: Identifiable {
        let id: String
        let titlu: String
        let subtitlu: String?
        let oraStart: Int
        let durataOre: Int
        let fel: Fel
        /// Rezervare venită de pe site la care proprietarul încă nu a răspuns.
        var inAsteptare = false
        /// Ziua intervalului — de aici pornește editarea orei.
        let zi: Date
        /// Prezent când intervalul face parte dintr-o serie săptămânală.
        var serieId: String?
        var terenId: String?
        /// Numele terenului, scris pe bloc când se văd toate terenurile.
        var teren: String?
        /// Split the bill, dacă organizatorul a împărțit nota.
        var impartire: ImpartireScurta?
        /// Prețul rezervării, pentru cât s-a strâns din el.
        var pret: Double?

        /// De unde vine ora ocupată. Culoarea blocului spune exact asta:
        /// proprietarul vrea întâi să știe pe cine are în față.
        enum Fel {
            /// Rezervare de pe site (verde), notată la telefon (albastru),
            /// eveniment privat sau oră blocată pe mai multe zile (mov),
            /// rezervare cu nota împărțită, split the bill (galben).
            case site, telefon, privat, impartire
        }

        var culoare: Color {
            // De confirmat: roșu, oricare ar fi sursa.
            if inAsteptare { return Tema.intervalDeConfirmat }
            return switch fel {
            case .site: Tema.intervalSite
            case .telefon: Tema.intervalTelefon
            case .privat: Tema.intervalPrivat
            case .impartire: Tema.intervalImpartire
            }
        }

        /// Textul scris peste blocul colorat: alb, în afară de galben.
        var textPeBloc: Color { fel == .impartire && !inAsteptare ? Tema.textImpartire : .white }
        /// Culoarea textului colorat pe fond deschis (galbenul ar fi prea palid).
        var culoareText: Color { fel == .impartire && !inAsteptare ? Color(red: 0.72, green: 0.50, blue: 0.0) : culoare }

        var simbol: String {
            if inAsteptare { return "clock" }
            switch fel {
            case .site: return "globe"
            case .telefon: return "phone.fill"
            case .privat: return "lock.fill"
            case .impartire: return "person.3.fill"
            }
        }

        var etichetaFel: String {
            switch fel {
            case .site: inAsteptare ? "Rezervare pe site · de confirmat" : "Rezervare pe site"
            case .telefon: "Comandă telefonică"
            case .privat: serieId != nil ? "Oră blocată pe mai multe zile" : "Eveniment privat"
            case .impartire: inAsteptare ? "Split the bill · de confirmat" : "Split the bill"
            }
        }

        /// Rezervările clienților se mută altfel decât orele notate de
        /// proprietar: clientul trebuie să accepte noua oră.
        var esteRezervare: Bool { fel == .site || fel == .impartire }

        /// Rezervarea fără răspuns păstrează culoarea sursei, dar se desenează
        /// mai stinsă și cu contur întrerupt: se vede și de unde vine, și că
        /// mai așteaptă ceva de la proprietar.
        var opacitateFundal: Double { 1 }

        var titluScurt: String {
            titlu.split(separator: " ").first.map(String.init) ?? titlu
        }

        /// Prescurtat, pentru coloanele înguste din vizualizarea pe săptămână.
        var intervalScurt: String {
            String(format: "%02d–%02d", oraStart, oraStart + durataOre)
        }

        /// Întreg, pentru orice loc în care încape: „09:00 – 11:00”.
        var interval: String {
            String(format: "%02d:00 – %02d:00", oraStart, oraStart + durataOre)
        }

        var durataText: String {
            "\(durataOre) \(durataOre == 1 ? "oră" : "ore")"
        }
    }

    /// Evenimentele zilei, cu poziția tăiată la marginile programului afișat.
    ///
    /// Programul unui teren se poate schimba după ce s-au făcut rezervări, iar
    /// o rezervare rămasă dinainte de ora de deschidere primea un decalaj
    /// negativ: se desena deasupra grilei, peste rezumatul zilei. Textul rămâne
    /// intervalul adevărat; doar dreptunghiul e tăiat.
    private func evenimenteVizibile(_ zi: Date) -> [(eveniment: Eveniment, start: Int, durata: Int)] {
        guard let prima = ore.first, let ultima = ore.last else { return [] }
        let inchidere = ultima + 1
        return evenimente(zi).compactMap { eveniment in
            let start = max(eveniment.oraStart, prima)
            let final = min(eveniment.oraStart + eveniment.durataOre, inchidere)
            guard final > start else { return nil }
            return (eveniment, start, final - start)
        }
    }

    private func evenimente(_ zi: Date) -> [Eveniment] {
        let afisate = terenuriAfisate
        guard !afisate.isEmpty else { return [] }
        let iduri = Set(afisate.map(\.id))
        let nume = Dictionary(uniqueKeysWithValues: afisate.map { ($0.id, $0.nume) })
        // Numele terenului apare pe bloc doar când se văd mai multe.
        let cuNume = afisate.count > 1
        let calendar = Calendar.current
        var rezultat: [Eveniment] = []

        func ceasuri(_ inceput: Date, _ sfarsit: Date) -> (Int, Int)? {
            guard calendar.isDate(inceput, inSameDayAs: zi) else { return nil }
            let start = calendar.component(.hour, from: inceput)
            let ore = max(1, Int((sfarsit.timeIntervalSince(inceput) / 3600).rounded()))
            return (start, ore)
        }

        for rezervare in rezervari where iduri.contains(rezervare.teren.id) {
            // Doar ce ocupă terenul: anulările și split the bill-ul la care nu
            // s-au strâns banii (sau oprit de organizator) dispar din calendar.
            guard rezervare.status == .confirmata || rezervare.status == .inAsteptare,
                  !["ESUATA", "ANULATA"].contains(rezervare.impartire?.stare ?? ""),
                  let (start, durata) = ceasuri(rezervare.inceput, rezervare.sfarsit)
            else { continue }
            rezultat.append(
                Eveniment(
                    id: rezervare.id,
                    titlu: rezervare.client?.nume ?? "Client",
                    subtitlu: rezervare.client?.telefon,
                    oraStart: start,
                    durataOre: durata,
                    fel: rezervare.impartire != nil ? .impartire : .site,
                    inAsteptare: rezervare.status == .inAsteptare,
                    zi: zi,
                    terenId: rezervare.teren.id,
                    teren: cuNume ? nume[rezervare.teren.id] : nil,
                    impartire: rezervare.impartire,
                    pret: rezervare.pretTotal
                )
            )
        }

        for blocare in blocari where iduri.contains(blocare.terenId) {
            guard let (start, durata) = ceasuri(blocare.inceput, blocare.sfarsit) else { continue }
            // Cu nume de client, ora a fost luată la telefon; fără, e
            // evenimentul propriu al proprietarului.
            let areClient = !(blocare.clientNume ?? "").trimmingCharacters(in: .whitespaces).isEmpty
            rezultat.append(
                Eveniment(
                    id: blocare.id,
                    titlu: blocare.clientNume ?? blocare.motiv ?? "Eveniment privat",
                    subtitlu: blocare.clientTelefon ?? blocare.motiv,
                    oraStart: start,
                    durataOre: durata,
                    // O serie (aceeași oră pe mai multe zile) e mov, ca evenimentele private.
                    fel: blocare.serieId != nil ? .privat : (areClient ? .telefon : .privat),
                    zi: zi,
                    serieId: blocare.serieId,
                    terenId: blocare.terenId,
                    teren: cuNume ? nume[blocare.terenId] : nil
                )
            )
        }

        return rezultat
    }

    struct CelulaLibera: Identifiable {
        let zi: Date
        let ora: Int
        /// Terenul pe care se ocupă ora (cu „Toate terenurile”, primul liber).
        var terenId: String?
        var id: String { "\(zi.timeIntervalSince1970)-\(ora)" }
    }

    /// Ora liberă apăsată: o ocupă pe primul teren afișat liber atunci. Dacă
    /// toate sunt ocupate sau închise, deschide blocarea, unde se alege terenul.
    private func deschideCelula(_ zi: Date, _ ora: Int) {
        if let teren = terenLiber(zi, ora) {
            celulaLibera = CelulaLibera(zi: zi, ora: ora, terenId: teren.id)
        } else {
            arataBlocare = true
        }
    }

    /// Ora liberă apăsată în coloana unui teren: o ocupă pe terenul acela.
    private func deschideCelula(_ zi: Date, _ ora: Int, teren: Teren) {
        let ocupat = evenimente(zi).contains {
            $0.terenId == teren.id && ora >= $0.oraStart && ora < $0.oraStart + $0.durataOre
        }
        guard !ocupat, deschis(teren, ora) else { return }
        celulaLibera = CelulaLibera(zi: zi, ora: ora, terenId: teren.id)
    }

    /// Câte ore la rând sunt libere de la ora aleasă — limita pentru durată.
    private func maximOreLibere(_ zi: Date, de la: Int, teren terenId: String? = nil) -> Int {
        let ocupate = Set(
            evenimenteVizibile(zi)
                .filter { terenId == nil || $0.eveniment.terenId == terenId }
                .flatMap { $0.start..<($0.start + $0.durata) }
        )
        var total = 0
        var ora = la
        while ora < (ore.last.map { $0 + 1 } ?? la), !ocupate.contains(ora) {
            total += 1
            ora += 1
        }
        return max(1, total)
    }

    // MARK: - Săptămâna

    private var intervalSaptamana: String {
        guard let ultima = zile.last else { return "" }
        return "\(inceputSaptamana.ziScurta) – \(ultima.ziScurta)"
    }

    private var esteSaptamanaCurenta: Bool {
        Calendar.current.isDate(inceputSaptamana, inSameDayAs: Self.startulSaptamanii(Date()))
    }

    private func muta(_ saptamani: Int) {
        withAnimation(.snappy) {
            inceputSaptamana = Calendar.current.date(
                byAdding: .weekOfYear, value: saptamani, to: inceputSaptamana
            ) ?? inceputSaptamana
        }
    }

    #if DEBUG
    private static func dinText(_ text: String) -> Date? {
        let bucati = text.split(separator: "-").compactMap { Int($0) }
        guard bucati.count == 3 else { return nil }
        return Calendar.current.date(
            from: DateComponents(year: bucati[0], month: bucati[1], day: bucati[2])
        )
    }
    #endif

    private static func startulSaptamanii(_ data: Date) -> Date {
        var calendar = Calendar.current
        calendar.firstWeekday = 2 // luni
        let componente = calendar.dateComponents([.yearForWeekOfYear, .weekOfYear], from: data)
        return calendar.date(from: componente) ?? calendar.startOfDay(for: data)
    }

    /// Zilele de care are nevoie ecranul acum: săptămâna sau ziua aleasă, plus
    /// cele două săptămâni de la azi din bara de zile, cu o margine în jur.
    private var fereastraNecesara: (de: Date, pana: Date) {
        let calendar = Calendar.current
        let azi = calendar.startOfDay(for: Date())
        let referinta = mod == .zi ? ziAleasa : inceputSaptamana
        let de = calendar.date(byAdding: .day, value: -14, to: min(azi, referinta)) ?? referinta
        let pana = calendar.date(byAdding: .day, value: 42, to: max(azi, referinta)) ?? referinta
        return (de, pana)
    }

    /// Adevărat dacă zilele afișate acum au fost deja încărcate.
    private var fereastraAcopera: Bool {
        guard let fereastra else { return false }
        let calendar = Calendar.current
        let inceput = mod == .zi ? ziAleasa : inceputSaptamana
        let sfarsit = calendar.date(byAdding: .day, value: mod == .zi ? 1 : 7, to: inceput) ?? inceput
        return inceput >= fereastra.de && sfarsit <= fereastra.pana
    }

    private func incarca() async {
        let necesara = fereastraNecesara
        let iso = ISO8601DateFormatter()
        let perioada = ["de": iso.string(from: necesara.de), "pana": iso.string(from: necesara.pana)]
        async let t: [Teren]? = try? await ApiClient.shared.cere("business/terenuri", ca: [Teren].self)
        async let r: [Rezervare]? = try? await ApiClient.shared.cere("rezervari", parametri: perioada, ca: [Rezervare].self)
        async let b: [Blocare]? = try? await ApiClient.shared.cere("business/blocari", parametri: perioada, ca: [Blocare].self)

        terenuri = await t ?? []
        rezervari = await r ?? []
        blocari = await b ?? []
        fereastra = necesara

        if let id = terenAles?.id, let actualizat = terenuri.first(where: { $0.id == id }) {
            terenAles = actualizat
        } else {
            terenAles = terenuri.first
        }
        // Prima dată, cu mai multe terenuri, se văd toate rezervările contului.
        if primaIncarcare {
            vedeToate = terenuri.count > 1
            primaIncarcare = false
        }
        seIncarca = false
    }
}

// MARK: - Ce e într-un bloc

private struct DetaliuEveniment: View {
    let eveniment: CalendarView.Eveniment
    let teren: Teren?
    let reincarca: () -> Void

    @Environment(\.dismiss) private var inchide
    @State private var oraNoua: Int
    @State private var durataNoua: Int
    @State private var seSalveaza = false
    @State private var seSterge = false
    @State private var stergeSeria = false
    @State private var eroare: String?

    init(eveniment: CalendarView.Eveniment, teren: Teren?, reincarca: @escaping () -> Void) {
        self.eveniment = eveniment
        self.teren = teren
        self.reincarca = reincarca
        _oraNoua = State(initialValue: eveniment.oraStart)
        // Dacă programul terenului s-a scurtat după ce s-a făcut rezervarea,
        // durata veche ar ieși din intervalul stepperului și ora propusă ar
        // trece de închidere.
        let panaLaInchidere = max(1, (teren?.oraInchidere ?? 24) - eveniment.oraStart)
        _durataNoua = State(initialValue: min(eveniment.durataOre, panaLaInchidere))
    }

    private var esteBlocare: Bool { !eveniment.esteRezervare }

    private var deschidere: Int { teren?.oraDeschidere ?? 0 }
    private var inchidere: Int { teren?.oraInchidere ?? 24 }

    private var oreDePornire: [Int] {
        Array(min(deschidere, eveniment.oraStart)..<max(inchidere, eveniment.oraStart + 1))
    }

    /// Cât poate ține intervalul fără să treacă de ora de închidere.
    private var maximDurata: Int {
        max(1, inchidere - oraNoua)
    }

    private var schimbat: Bool {
        oraNoua != eveniment.oraStart || durataNoua != eveniment.durataOre
    }

    var body: some View {
        Form {
            Section {
                HStack(spacing: 10) {
                    Image(systemName: eveniment.simbol)
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(.white)
                        .frame(width: 34, height: 34)
                        .background(eveniment.culoare, in: .circle)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(eveniment.titlu).font(.headline)
                        Text(eveniment.etichetaFel).font(.caption).foregroundStyle(.secondary)
                    }
                }
                LabeledContent("Ora", value: eveniment.interval)
                if eveniment.serieId != nil {
                    LabeledContent("Face parte din", value: "O serie de blocări")
                }
                if let subtitlu = eveniment.subtitlu, !subtitlu.isEmpty {
                    LabeledContent("Detalii", value: subtitlu)
                }
                if let impartire = eveniment.impartire {
                    ProgresImpartire(impartire: impartire, total: eveniment.pret ?? 0)
                }
            }

            Section {
                Picker("Începe la", selection: $oraNoua) {
                    ForEach(oreDePornire, id: \.self) { ora in
                        Text(String(format: "%02d:00", ora)).tag(ora)
                    }
                }
                // Proprietarul alege direct ora de final, nu o durată de socotit.
                Picker("Se termină la", selection: Binding(
                    get: { oraNoua + durataNoua },
                    set: { durataNoua = $0 - oraNoua }
                )) {
                    ForEach((oraNoua + 1)...(oraNoua + maximDurata), id: \.self) { ora in
                        Text(String(format: "%02d:00", ora)).tag(ora)
                    }
                }
                LabeledContent(
                    "Devine",
                    value: String(format: "%02d:00 – %02d:00", oraNoua, oraNoua + durataNoua)
                )
            } header: {
                Text("Schimbă ora")
            } footer: {
                Text(eveniment.esteRezervare
                     ? "Clientul primește propunerea și trebuie să o accepte."
                     : "Se schimbă pe loc, fără să mai fie nevoie să ștergi ora și să o scrii din nou.")
            }

            if let eroare {
                Section { Text(eroare).font(.footnote).foregroundStyle(.red) }
            }

            Section {
                Button(action: salveaza) {
                    HStack {
                        Spacer()
                        if seSalveaza {
                            ProgressView().tint(.white)
                        } else {
                            Text(eveniment.esteRezervare ? "Propune ora nouă" : "Salvează ora")
                                .fontWeight(.semibold)
                        }
                        Spacer()
                    }
                }
                .disabled(seSalveaza || seSterge || !schimbat)
                .listRowBackground(schimbat && !seSalveaza ? Tema.accent : Color.gray.opacity(0.35))
                .foregroundStyle(.white)
            }

            Section {
                if esteBlocare {
                    Button(role: .destructive) {
                        sterge()
                    } label: {
                        HStack {
                            Text(eveniment.fel == .telefon ? "Anulează rezervarea" : "Șterge intervalul")
                            Spacer()
                            if seSterge && !stergeSeria { ProgressView() }
                        }
                    }
                    .disabled(seSterge || seSalveaza)

                    if let serieId = eveniment.serieId {
                        Button(role: .destructive) {
                            stergeToataSeria(serieId)
                        } label: {
                            HStack {
                                Text("Șterge toată seria")
                                Spacer()
                                if seSterge && stergeSeria { ProgressView() }
                            }
                        }
                        .disabled(seSterge || seSalveaza)
                    }
                } else {
                    Text("Aprobarea, respingerea și anularea rezervării rămân în secțiunea Rezervări.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
            }
        }
        .navigationTitle("Interval")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Închide") { inchide() } }
        }
        // Mutată târziu în zi, o rezervare de trei ore ar trece de închidere.
        .onChange(of: oraNoua) { _, _ in
            durataNoua = min(durataNoua, maximDurata)
        }
    }

    /// Orele notate de proprietar se mută pe loc; rezervările clienților pleacă
    /// ca propunere, fiindcă ora e o înțelegere cu cineva, nu o notiță.
    private func salveaza() {
        let calendar = Calendar.current
        guard
            let inceput = calendar.date(bySettingHour: oraNoua, minute: 0, second: 0, of: eveniment.zi),
            let sfarsit = calendar.date(byAdding: .hour, value: durataNoua, to: inceput)
        else { return }

        struct CorpBlocare: Encodable {
            let inceput: Date
            let sfarsit: Date
        }
        struct CorpRezervare: Encodable {
            let actiune = "propune-mutare"
            let inceput: Date
            let sfarsit: Date
        }

        eroare = nil
        seSalveaza = true

        Task {
            defer { seSalveaza = false }
            do {
                if eveniment.esteRezervare {
                    try await ApiClient.shared.cereFaraRaspuns(
                        "rezervari/\(eveniment.id)", metoda: "PATCH",
                        corp: CorpRezervare(inceput: inceput, sfarsit: sfarsit)
                    )
                } else {
                    try await ApiClient.shared.cereFaraRaspuns(
                        "business/blocari/\(eveniment.id)", metoda: "PATCH",
                        corp: CorpBlocare(inceput: inceput, sfarsit: sfarsit)
                    )
                }
                reincarca()
                inchide()
            } catch {
                eroare = error.localizedDescription
            }
        }
    }

    /// Șterge toate aparițiile viitoare, nu doar cea apăsată: o serie de un an
    /// s-ar dezactiva altfel apăsând de cincizeci de ori.
    private func stergeToataSeria(_ serieId: String) {
        struct Corp: Encodable { let serieId: String }
        struct Raspuns: Decodable { let sterse: Int }

        eroare = nil
        stergeSeria = true
        seSterge = true
        Task {
            defer { seSterge = false; stergeSeria = false }
            do {
                let _: Raspuns = try await ApiClient.shared.cere(
                    "business/blocari", metoda: "DELETE", corp: Corp(serieId: serieId), ca: Raspuns.self
                )
                reincarca()
                inchide()
            } catch {
                eroare = error.localizedDescription
            }
        }
    }

    private func sterge() {
        seSterge = true
        Task {
            defer { seSterge = false }
            do {
                try await ApiClient.shared.cereFaraRaspuns(
                    "business/blocari/\(eveniment.id)", metoda: "DELETE"
                )
                reincarca()
                inchide()
            } catch {
                eroare = error.localizedDescription
            }
        }
    }
}

// MARK: - Interval liber

private struct IntervalNou: View {
    let teren: Teren?
    let zi: Date
    let ora: Int
    let maximOre: Int
    let reincarca: () -> Void

    @Environment(\.dismiss) private var inchide
    @State private var mod = Mod.rezervare
    @State private var durata = 1
    @State private var clientNume = ""
    @State private var clientTelefon = ""
    @State private var motiv = ""
    @State private var eroare: String?
    @State private var seTrimite = false

    private enum Mod: String, CaseIterable {
        case rezervare = "Rezervare"
        case blocare = "Blocare"
    }

    private var gata: Bool {
        mod == .blocare || !clientNume.trimmingCharacters(in: .whitespaces).isEmpty
    }

    var body: some View {
        Form {
            Section {
                LabeledContent("Ziua", value: zi.ziLunga.capitalized)
                LabeledContent(
                    "Ora",
                    value: String(format: "%02d:00 – %02d:00", ora, ora + durata)
                )
                if let teren { LabeledContent("Teren", value: teren.nume) }
            }

            Section {
                Picker("Tip", selection: $mod.animation()) {
                    ForEach(Mod.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)

                Picker("Se termină la", selection: Binding(
                    get: { ora + durata },
                    set: { durata = $0 - ora }
                )) {
                    ForEach((ora + 1)...(ora + maximOre), id: \.self) { final in
                        Text(String(format: "%02d:00", final)).tag(final)
                    }
                }
            } footer: {
                Text(mod == .rezervare
                     ? "Pentru cererile primite la telefon."
                     : "Pentru mentenanță sau evenimente proprii.")
            }

            if mod == .rezervare {
                Section("Client") {
                    TextField("Nume", text: $clientNume)
                    TextField("Telefon (opțional)", text: $clientTelefon)
                        .keyboardType(.phonePad)
                }
            } else {
                Section("Motiv (opțional)") {
                    TextField("ex. mentenanță gazon", text: $motiv)
                }
            }

            if let eroare {
                Section { Text(eroare).font(.footnote).foregroundStyle(.red) }
            }

            Section {
                Button(action: trimite) {
                    HStack {
                        Spacer()
                        if seTrimite {
                            ProgressView().tint(.white)
                        } else {
                            Text(mod == .rezervare ? "Salvează rezervarea" : "Blochează")
                                .fontWeight(.semibold)
                        }
                        Spacer()
                    }
                }
                .disabled(seTrimite || !gata)
                .listRowBackground(gata ? Tema.accent : Color.gray.opacity(0.35))
                .foregroundStyle(.white)
            }
        }
        .navigationTitle("Interval liber")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Renunță") { inchide() } }
        }
    }

    private func trimite() {
        guard let teren else { return }
        let calendar = Calendar.current
        guard
            let inceput = calendar.date(bySettingHour: ora, minute: 0, second: 0, of: zi),
            let sfarsit = calendar.date(byAdding: .hour, value: durata, to: inceput)
        else { return }

        struct Corp: Encodable {
            let terenId: String
            let inceput: Date
            let sfarsit: Date
            let motiv: String?
            let clientNume: String?
            let clientTelefon: String?
        }

        eroare = nil
        seTrimite = true

        Task {
            defer { seTrimite = false }
            do {
                try await ApiClient.shared.cereFaraRaspuns(
                    "business/blocari", metoda: "POST",
                    corp: Corp(
                        terenId: teren.id,
                        inceput: inceput,
                        sfarsit: sfarsit,
                        motiv: mod == .blocare ? (motiv.isEmpty ? nil : motiv) : "Rezervare telefonică",
                        clientNume: mod == .rezervare ? clientNume.trimmingCharacters(in: .whitespaces) : nil,
                        clientTelefon: mod == .rezervare && !clientTelefon.isEmpty ? clientTelefon : nil
                    )
                )
                reincarca()
                inchide()
            } catch {
                eroare = error.localizedDescription
            }
        }
    }
}

// MARK: - Blocul de timp din agenda zilei

/// Un interval ocupat, desenat ca un bloc plin de la ora de început până la
/// cea de final. Culoarea spune felul, iar textul spune orele — fără să fie
/// nevoie să numeri rânduri ca să afli până când e ocupat terenul.
private struct BlocZi: View {
    let eveniment: CalendarView.Eveniment
    let inaltime: CGFloat
    /// Terenurile stau pe coloane: blocul e mai îngust, iar terenul îl spune
    /// capul coloanei, deci nu se mai scrie pe bloc.
    var peColoane = false

    var body: some View {
        HStack(alignment: .top, spacing: peColoane ? 8 : 10) {
            // Muchia plină leagă vizual toate orele blocului.
            RoundedRectangle(cornerRadius: 2.5, style: .continuous)
                .fill(eveniment.culoare)
                .frame(width: 5)
                .padding(.vertical, 8)

            VStack(alignment: .leading, spacing: 3) {
                // Intervalul întreg, cu durata, dacă încape; altfel doar
                // intervalul, iar în coloana cea mai îngustă „09–11”.
                ViewThatFits(in: .horizontal) {
                    randInterval(eveniment.interval, cuDetalii: true)
                    randInterval(eveniment.interval, cuDetalii: false)
                    randInterval(eveniment.intervalScurt, cuDetalii: false)
                }

                (Text(eveniment.titlu).foregroundStyle(.primary)
                 + Text(peColoane ? "" : (eveniment.teren.map { " · \($0)" } ?? "")).foregroundStyle(.secondary))
                    .font(.footnote.weight(.semibold))
                    .lineLimit(peColoane && inaltime > 70 ? 2 : 1)

                // Sub 90pt (o oră) rândurile de mai jos nu mai încap fără să
                // se înghesuie, așa că le arătăm doar la blocurile mai lungi.
                if inaltime > 90 {
                    Label(eveniment.etichetaFel, systemImage: eveniment.simbol)
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }
                if inaltime > 130, let subtitlu = eveniment.subtitlu, !subtitlu.isEmpty {
                    Text(subtitlu)
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }
                Spacer(minLength: 0)
            }
            .padding(.vertical, 8)

            if !peColoane {
                Image(systemName: "chevron.right")
                    .font(.system(size: 10, weight: .semibold))
                    .foregroundStyle(.tertiary)
                    .padding(.top, 12)
                    .padding(.trailing, 10)
            }
        }
        .padding(.trailing, peColoane ? 6 : 0)
        .frame(maxWidth: .infinity, alignment: .leading)
        .frame(height: inaltime, alignment: .top)
        // Blocul stă peste rândurile goale ale orelor, deci fundalul trebuie
        // să fie opac. Doar cu tenta colorată, prin el se citeau „Liber” și
        // butonul de adăugare ale orelor de dedesubt.
        .background {
            RoundedRectangle(cornerRadius: 12, style: .continuous)
                .fill(Tema.fisa)
            RoundedRectangle(cornerRadius: 12, style: .continuous)
                .fill(eveniment.culoare.opacity(0.15))
        }
        .overlay {
            RoundedRectangle(cornerRadius: 12, style: .continuous)
                .stroke(
                    eveniment.culoare.opacity(eveniment.inAsteptare ? 0.7 : 0.35),
                    style: StrokeStyle(
                        lineWidth: eveniment.inAsteptare ? 1.5 : 1,
                        dash: eveniment.inAsteptare ? [4, 3] : []
                    )
                )
        }
    }

    private func randInterval(_ text: String, cuDetalii: Bool) -> some View {
        HStack(spacing: 6) {
            Text(text)
                .font(.subheadline.weight(.bold).monospacedDigit())
                .foregroundStyle(eveniment.culoareText)
                .fixedSize()
            if cuDetalii {
                Text(eveniment.durataText)
                    .font(.caption2.weight(.medium))
                    .padding(.horizontal, 6).padding(.vertical, 2)
                    .background(eveniment.culoare.opacity(0.16), in: .capsule)
                    .foregroundStyle(eveniment.culoareText)
                    .fixedSize()
                if let impartire = eveniment.impartire {
                    // Nota împărțită: câți au plătit, direct pe bloc.
                    Label("\(impartire.platite)/\(impartire.numarParti)", systemImage: "person.3.fill")
                        .font(.caption2.weight(.semibold))
                        .padding(.horizontal, 6).padding(.vertical, 2)
                        .background(Color.orange.opacity(0.16), in: .capsule)
                        .foregroundStyle(impartire.stare == "COMPLETA" ? Tema.accent : .orange)
                        .fixedSize()
                }
            }
        }
    }
}
