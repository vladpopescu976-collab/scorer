import SwiftUI

struct RezervariBusinessView: View {
    @State private var rezervari: [Rezervare] = []
    @State private var seIncarca = true
    @State private var filtru: StatusRezervare?
    @State private var eroare: String?
    @State private var dePropus: Rezervare?
    /// Implicit: ultima rezervare primită e sus.
    @State private var ordine = OrdineRezervari.noi

    @State private var perioada = Perioada.toate

    enum OrdineRezervari: String, CaseIterable, Identifiable {
        case noi = "Când a fost făcută"
        case data = "Data jocului"
        case deConfirmat = "De confirmat întâi"
        case valoare = "Valoare"
        var id: String { rawValue }

        /// Ce scrie în banda verde, după ordinea aleasă.
        var accent: String {
            switch self {
            case .noi: "Cele mai noi sus."
            case .data: "După data jocului."
            case .deConfirmat: "De confirmat întâi."
            case .valoare: "Cele mai mari sus."
            }
        }
    }

    enum Perioada: String, CaseIterable, Identifiable {
        case toate = "Oricând"
        case azi = "Azi"
        case maine = "Mâine"
        case saptamana = "Următoarele 7 zile"
        case trecute = "Trecute"
        var id: String { rawValue }
    }

    private var filtreActive: Int {
        (ordine != .noi ? 1 : 0) + (filtru != nil ? 1 : 0) + (perioada != .toate ? 1 : 0)
    }

    private func inPerioada(_ r: Rezervare, acum: Date) -> Bool {
        let cal = Calendar.current
        switch perioada {
        case .toate: return true
        case .azi: return cal.isDateInToday(r.inceput)
        case .maine: return cal.isDateInTomorrow(r.inceput)
        case .saptamana:
            let start = cal.startOfDay(for: acum)
            guard let final = cal.date(byAdding: .day, value: 8, to: start) else { return true }
            return r.inceput >= start && r.inceput < final
        case .trecute: return r.sfarsit < acum
        }
    }

    private var vizibile: [Rezervare] {
        let acum = Date()
        let filtrate = rezervari.filter { r in
            (filtru == nil || r.status == filtru) && inPerioada(r, acum: acum)
        }
        return filtrate.sorted { a, b in
            switch ordine {
            case .deConfirmat where (a.status == .inAsteptare) != (b.status == .inAsteptare):
                return a.status == .inAsteptare
            case .valoare:
                return a.pretTotal > b.pretTotal
            case .data:
                let viitorA = a.inceput >= acum, viitorB = b.inceput >= acum
                if viitorA != viitorB { return viitorA }
                return viitorA ? a.inceput < b.inceput : a.inceput > b.inceput
            default:
                return (a.creataLa ?? a.inceput) > (b.creataLa ?? b.inceput)
            }
        }
    }

    var body: some View {
        List {
            if seIncarca {
                HStack { Spacer(); ProgressView(); Spacer() }
            } else if vizibile.isEmpty {
                StareGoala(
                    simbol: "tray",
                    titlu: "Nicio rezervare",
                    detaliu: "Aici apar cererile primite pe terenurile tale."
                )
                .listRowSeparator(.hidden)
            } else {
                ForEach(vizibile) { rezervare in
                    CardRezervareBusiness(
                        rezervare: rezervare,
                        aproba: { Task { await actiune(rezervare, "aproba") } },
                        respinge: { Task { await actiune(rezervare, "respinge") } },
                        propune: { dePropus = rezervare }
                    )
                }
            }
        }
        .listStyle(.plain)
        .navigationTitle("Rezervări")
        .navigationBarTitleDisplayMode(.inline)
        .antetVerde("Panou", titlu: "Rezervări.", accent: ordine.accent)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Menu {
                    Picker(selection: $ordine) {
                        ForEach(OrdineRezervari.allCases) { Text($0.rawValue).tag($0) }
                    } label: { Label("Ordine", systemImage: "arrow.up.arrow.down") }
                    .pickerStyle(.menu)

                    Picker(selection: $filtru) {
                        Text("Toate").tag(StatusRezervare?.none)
                        ForEach([StatusRezervare.inAsteptare, .confirmata, .mutarePropusa, .respinsa, .anulata], id: \.self) {
                            Text($0.eticheta).tag(Optional($0))
                        }
                    } label: { Label("Status", systemImage: "checkmark.circle") }
                    .pickerStyle(.menu)

                    Picker(selection: $perioada) {
                        ForEach(Perioada.allCases) { Text($0.rawValue).tag($0) }
                    } label: { Label("Perioada jocului", systemImage: "calendar") }
                    .pickerStyle(.menu)

                    if filtreActive > 0 {
                        Divider()
                        Button("Resetează", role: .destructive) {
                            ordine = .noi; filtru = nil; perioada = .toate
                        }
                    }
                } label: {
                    Image(systemName: filtreActive > 0
                          ? "line.3.horizontal.decrease.circle.fill"
                          : "line.3.horizontal.decrease.circle")
                        .font(.system(size: 19, weight: .medium))
                        .foregroundStyle(Tema.accent)
                }
                .accessibilityLabel("Filtre și ordine")
            }
        }
        .refreshable { await incarca() }
        .task { await incarca() }
        // O notificare despre o rezervare nouă: lista se reîmprospătează.
        .onReceive(NotificationCenter.default.publisher(for: .deschideRezervari)) { _ in
            Task { await incarca() }
        }
        .sheet(item: $dePropus) { rezervare in
            NavigationStack {
                PropuneMutareView(rezervare: rezervare) { Task { await incarca() } }
            }
        }
        .alert("Eroare", isPresented: .init(get: { eroare != nil }, set: { if !$0 { eroare = nil } })) {
            Button("OK", role: .cancel) { eroare = nil }
        } message: {
            Text(eroare ?? "")
        }
    }

    private func incarca() async {
        do {
            // Ultimele 90 de zile și tot ce urmează: istoricul întreg creștea cu
            // fiecare săptămână și încetinea lista la fiecare deschidere.
            let de = Calendar.current.date(byAdding: .day, value: -90, to: Date()) ?? Date()
            rezervari = try await ApiClient.shared.cere(
                "rezervari", parametri: ["de": ISO8601DateFormatter().string(from: de)], ca: [Rezervare].self
            )
        } catch {
            eroare = error.localizedDescription
        }
        seIncarca = false
    }

    private func actiune(_ rezervare: Rezervare, _ nume: String) async {
        struct Corp: Encodable { let actiune: String }
        do {
            try await ApiClient.shared.cereFaraRaspuns(
                "rezervari/\(rezervare.id)", metoda: "PATCH", corp: Corp(actiune: nume)
            )
            await incarca()
        } catch {
            eroare = error.localizedDescription
        }
    }
}

struct CardRezervareBusiness: View {
    let rezervare: Rezervare
    let aproba: () -> Void
    let respinge: () -> Void
    let propune: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(rezervare.client?.nume ?? "Client").font(.headline)
                    Text(rezervare.teren.nume).font(.caption).foregroundStyle(.secondary)
                }
                Spacer()
                // Pentru proprietar, cererea fără răspuns e „De confirmat”, cu roșu.
                if rezervare.status == .inAsteptare {
                    Pastila(text: "De confirmat", culoare: Tema.intervalDeConfirmat, simbol: rezervare.status.simbol)
                } else {
                    Pastila(text: rezervare.status.eticheta, culoare: rezervare.status.culoare, simbol: rezervare.status.simbol)
                }
            }

            Text("\(rezervare.inceput.ziScurta) · \(rezervare.inceput.oraScurta)–\(rezervare.sfarsit.oraScurta)")
                .font(.subheadline)

            if let impartire = rezervare.impartire {
                ProgresImpartire(impartire: impartire, total: rezervare.pretTotal)
            }

            HStack {
                Text("\(Int(rezervare.pretTotal)) RON")
                    .font(.footnote.monospaced()).foregroundStyle(.secondary)
                if let telefon = rezervare.client?.telefon, !telefon.isEmpty {
                    Spacer()
                    // `URL(string:)!` crăpa aici: un număr scris cu spații
                    // („0722 123 456”) dă nil, iar forțarea oprea aplicația.
                    TelefonApelabil(telefon: telefon, marime: .caption)
                }
            }

            if let observatii = rezervare.observatii, !observatii.isEmpty {
                Text(observatii).font(.caption).foregroundStyle(.secondary)
            }

            if rezervare.status == .inAsteptare {
                HStack {
                    Button("Aprobă", systemImage: "checkmark", action: aproba)
                        .buttonStyle(.borderedProminent).controlSize(.small).tint(.green)
                    Button("Respinge", systemImage: "xmark", action: respinge)
                        .buttonStyle(.bordered).controlSize(.small).tint(.red)
                    Button("Mută", systemImage: "clock.arrow.trianglehead.2.counterclockwise.rotate.90", action: propune)
                        .buttonStyle(.bordered).controlSize(.small)
                }
                .font(.footnote)
            } else if rezervare.status == .confirmata {
                Button("Propune altă oră", systemImage: "clock", action: propune)
                    .buttonStyle(.bordered).controlSize(.small).font(.footnote)
            }
        }
        .padding(.vertical, 6)
    }
}

/// Split the bill pe scurt, pentru proprietar: câți au plătit sau cum s-a terminat.
struct EtichetaImpartire: View {
    let impartire: ImpartireScurta

    var body: some View {
        Pastila(text: text, culoare: culoare, simbol: "person.3.fill")
    }

    private var text: String {
        switch impartire.stare {
        case "COMPLETA": return "Split the bill · plătit integral"
        case "ESUATA": return "Split the bill · banii nu s-au strâns"
        case "ANULATA": return "Split the bill · oprit de organizator"
        default: return "Split the bill · \(impartire.platite) din \(impartire.numarParti) au plătit"
        }
    }

    private var culoare: Color {
        switch impartire.stare {
        case "COMPLETA": return Tema.accent
        case "ESUATA": return .red
        case "ANULATA": return .gray
        default: return .orange
        }
    }
}

/// Cât s-a strâns din notă, cât mai lipsește și cât timp mai au jucătorii.
struct ProgresImpartire: View {
    let impartire: ImpartireScurta
    let total: Double

    private var strans: Double { min(impartire.strans ?? 0, total) }
    private var rest: Double { max(0, total - strans) }
    private var seStrange: Bool { impartire.stare == nil || impartire.stare == "STRANGE" }

    private var culoare: Color {
        switch impartire.stare {
        case "COMPLETA": return Tema.accent
        case "ESUATA": return .red
        case "ANULATA": return .gray
        default: return .orange
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 7) {
            EtichetaImpartire(impartire: impartire)

            ProgressView(value: strans, total: max(total, 1))
                .tint(culoare)

            HStack(alignment: .firstTextBaseline) {
                (Text("Strâns ").foregroundStyle(.secondary)
                 + Text("\(lei(strans)) din \(lei(total)) RON").fontWeight(.semibold))
                    .font(.caption)
                Spacer(minLength: 6)
                if seStrange && rest > 0 {
                    Text("mai sunt \(lei(rest)) RON")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(culoare)
                }
            }

            if seStrange, let termen = impartire.termen {
                // Se actualizează singur în fiecare minut.
                TimelineView(.periodic(from: .now, by: 60)) { context in
                    Label(timpRamas(pana: termen, acum: context.date), systemImage: "timer")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
        }
        .padding(10)
        .background(culoare.opacity(0.07), in: .rect(cornerRadius: 12, style: .continuous))
    }

    private func lei(_ suma: Double) -> String {
        suma.formatted(.number.precision(.fractionLength(0...2)).locale(Locale(identifier: "ro_RO")))
    }

    private func timpRamas(pana termen: Date, acum: Date) -> String {
        let secunde = Int(termen.timeIntervalSince(acum))
        guard secunde > 0 else { return "Timpul pentru plată s-a terminat" }
        let ore = secunde / 3600
        let minute = (secunde % 3600) / 60
        if ore >= 24 { return "Mai au \(ore / 24) z \(ore % 24) h să plătească" }
        if ore > 0 { return "Mai au \(ore) h \(minute) min să plătească" }
        return "Mai au \(max(minute, 1)) min să plătească"
    }
}

struct PropuneMutareView: View {
    let rezervare: Rezervare
    let laFinal: () -> Void

    @Environment(\.dismiss) private var inchide
    @State private var zi: Date
    @State private var start: Date
    @State private var sfarsit: Date
    @State private var nota = ""
    @State private var eroare: String?
    @State private var seTrimite = false

    init(rezervare: Rezervare, laFinal: @escaping () -> Void) {
        self.rezervare = rezervare
        self.laFinal = laFinal
        _zi = State(initialValue: rezervare.inceput)
        _start = State(initialValue: rezervare.inceput)
        _sfarsit = State(initialValue: rezervare.sfarsit)
    }

    var body: some View {
        Form {
            Section("Noua oră") {
                DatePicker("Ziua", selection: $zi, displayedComponents: .date)
                DatePicker("Start", selection: $start, displayedComponents: .hourAndMinute)
                DatePicker("Sfârșit", selection: $sfarsit, displayedComponents: .hourAndMinute)
            }
            Section("Mesaj (opțional)") {
                TextField("Ex. avem mentenanță la ora aceea.", text: $nota, axis: .vertical)
                    .lineLimit(2...4)
            }
            if let eroare {
                Section { Text(eroare).font(.footnote).foregroundStyle(.red) }
            }
            Section {
                Button {
                    trimite()
                } label: {
                    HStack { Spacer(); Text("Trimite propunerea").fontWeight(.semibold); Spacer() }
                }
                .disabled(seTrimite)
                .listRowBackground(Tema.accent)
                .foregroundStyle(.white)
            }
        }
        .navigationTitle("Propune o nouă oră")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Renunță") { inchide() } }
        }
    }

    private func trimite() {
        // Ziua vine din primul selector, ora din celelalte două.
        let calendar = Calendar.current
        let componenteZi = calendar.dateComponents([.year, .month, .day], from: zi)
        func combina(_ ora: Date) -> Date? {
            var c = componenteZi
            let o = calendar.dateComponents([.hour, .minute], from: ora)
            c.hour = o.hour
            c.minute = o.minute
            return calendar.date(from: c)
        }
        guard let inceput = combina(start), let final = combina(sfarsit) else { return }

        struct Corp: Encodable {
            let actiune = "propune-mutare"
            let inceput: Date
            let sfarsit: Date
            let nota: String?
        }

        seTrimite = true
        Task {
            defer { seTrimite = false }
            do {
                try await ApiClient.shared.cereFaraRaspuns(
                    "rezervari/\(rezervare.id)",
                    metoda: "PATCH",
                    corp: Corp(inceput: inceput, sfarsit: final, nota: nota.isEmpty ? nil : nota)
                )
                laFinal()
                inchide()
            } catch {
                eroare = error.localizedDescription
            }
        }
    }
}
